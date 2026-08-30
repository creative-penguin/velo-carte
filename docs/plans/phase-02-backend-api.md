# Phase 2 — Backend API (NestJS + PostGIS)

**Estimate:** 8–10 days · **Depends on:** Phases 0, 1 · **Branch:** `phase-02-backend-api`

## Goal

Implement every endpoint in [../API-CONTRACT.md](../API-CONTRACT.md) except the
authenticated ones owned by Phase 8, so the mobile app has a real backend to build
against. The API is a backend-for-frontend: it composes GraphHopper custom models from a
user preference, computes the infrastructure statistics the app displays, proxies and
caches geocoding, and owns the database schema.

## Entry criteria

- Phase 0 merged; `@velo/shared` schemas available.
- Phase 1 merged; GraphHopper reachable at `GRAPHHOPPER_URL` with the five profiles and
  the named-route index built.

## Deliverables

```
apps/api/src/modules/
├── routing/      routing.controller.ts  routing.service.ts
│                 custom-model.builder.ts  route-stats.service.ts
│                 named-routes.service.ts  graphhopper.client.ts
├── geocoding/    geocoding.controller.ts  photon.provider.ts  nominatim.provider.ts
├── elevation/    elevation.controller.ts  elevation.service.ts
├── routes/       saved-routes.controller.ts  saved-routes.service.ts  gpx.service.ts
├── rides/        rides.controller.ts  rides.service.ts
└── health/       (extended: reports GraphHopper status and regions)
apps/api/src/db/schema/  users.ts  saved-routes.ts  rides.ts
apps/api/src/common/     cache/  problem/  guards/  interceptors/
apps/api/test/           e2e specs + fixtures
```

## Tasks

### 1. Routing provider abstraction

Define a `RoutingProvider` interface and select the implementation by config:

```ts
interface RoutingProvider {
  plan(waypoints: Waypoint[], options: RouteOptions): Promise<Route[]>;
  match(points: LonLat[], opts: MatchOptions): Promise<MatchResult>;
  health(): Promise<ProviderHealth>;
}
```

`SelfHostedGraphHopperProvider` is the only implementation v1 ships. The interface exists
because the routing engine and its host are the two things most likely to change — the app
only ever calls `/v1/routes/plan`, so a swap is a backend config change with zero app releases
(see [../adr/0008-staged-hosting.md](../adr/0008-staged-hosting.md)). Phase 1's eval harness is
how such a swap is proved safe.

Do not build a second implementation speculatively. One interface, one implementation, and a
seam where a seam is genuinely likely.

**Done when** the routing module depends only on the interface, and a fake provider drives the
controller tests.

### 2. GraphHopper client

`graphhopper.client.ts` — a thin typed HTTP client with a timeout (5 s), two retries with
jittered backoff on 5xx/network errors only, a circuit breaker that opens after 5
consecutive failures, and structured logging of upstream latency. It maps GraphHopper
error bodies onto our `PROBLEM_TYPES`: `PointNotFoundException` →
`point-not-routable` with the offending index, connection failures → `routing-unavailable`.

Never let a GraphHopper error string reach the client. Ours is the only vocabulary the app
understands.

**Done when** unit tests with a mocked upstream cover success, each error mapping, retry
behaviour and breaker opening.

### 3. Custom model builder

`custom-model.builder.ts` turns a `RouteOptions` into a GraphHopper request:

```ts
buildRouteRequest(waypoints: Waypoint[], options: RouteOptions): GraphHopperRequest
```

Rules:
- `preference` selects the profile (`bike_${preference}`).
- Modifiers (`eBike`, `avoidSteep`, `pavedOnly`, `avoidFerries`) merge the corresponding
  fragment from `custom_models/modifiers/` into a request-time `custom_model`, and set
  `"ch.disable": true` so the request takes the LM path.
- **No modifiers ⇒ no request-time custom model**, so the request uses CH and is ~10×
  faster. This branch is the difference between a 200 ms and a 900 ms response; test it
  explicitly.
- Always request `details=bike_network,road_class,surface,smoothness,average_slope`,
  `elevation=true`, `points_encoded=true` (precision 6, 3-D), `instructions=true`,
  and `locale` from options.
- `alternatives > 0` sets `algorithm=alternative_route` with sane
  `max_paths`/`max_share_factor`; alternatives force `ch.disable`.
- Merging must be **deterministic** — same options, byte-identical request — because the
  response cache is keyed on the request hash.

**Done when** a table-driven test asserts the exact emitted request for all 5 preferences
× 4 modifier combinations, including the CH/LM branch.

### 4. Route statistics

`route-stats.service.ts` converts GraphHopper `details` into `RouteStats`. Import the
shared statistics module from Phase 1 rather than reimplementing it — the eval harness and
production must agree by construction, and a lint rule forbids a local copy.

The mechanics: each detail is `[fromIdx, toIdx, value]` over the point list. Compute the
distance of each interval from the decoded geometry, then aggregate distance-weighted
shares per encoded value. `bikeInfraRatio` = share of distance where
`road_class == CYCLEWAY` **or** `bike_network != MISSING` **or** the edge carries a cycle
lane — and explicitly **not** counting sharrows/shared lanes (see
[../DATA-SOURCES.md](../DATA-SOURCES.md) §2; the headline number has to be honest).

`namedRoutes` comes from `named-routes.service.ts`: query the Phase 1 index by the route's
way ids, group by relation, sum distance, drop entries below 500 m, sort descending, cap
at 5.

Also compute `maxGradient` and `steepDistanceM` from consecutive elevation deltas, with the
same noise threshold `@velo/geo` uses for ascent — raw SRTM deltas produce nonsense
gradients otherwise.

**Done when** golden fixtures (recorded real GraphHopper responses committed under
`test/fixtures/`) produce expected statistics, shares sum to the route distance ± 1 m, and
a route with a known EuroVelo section reports it in `namedRoutes`.

### 5. `POST /v1/routes/plan`

Wire it together: validate with the `@velo/shared` schema, build the request, call
GraphHopper, decode geometry, compute stats, assemble `Route[]` per contract. Assign each
route a stable `id` (hash of its geometry) so the app can key and re-select it.

Enforce limits: ≤ 25 waypoints, ≤ 500 km total, coordinates inside a configured coverage
bbox (else `outside-coverage`).

Cache responses 10 minutes in Redis keyed on a hash of the request with coordinates rounded
to 5 dp. Route planning is bursty and repetitive — a user dragging a waypoint re-requests
constantly — and this cache is what keeps p95 inside budget.

**Done when** an e2e test against a real GraphHopper in CI plans a route between two known
points and asserts the full contract shape, and a cache-hit test shows no second upstream call.

### 6. Geocoding

`GET /v1/geocode/search` and `/reverse`. `photon.provider.ts` is primary,
`nominatim.provider.ts` the fallback behind a token-bucket limiter honouring 1 req/s with a
proper `User-Agent`. Both normalise upstream results into our contract shape, including
mapping OSM classes onto our `kind` taxonomy and computing `distanceM` when biased.

Cache 24 h keyed on `q|lat|lon|lang` with coordinates rounded to 3 dp and `q`
lowercased/trimmed. Debounce is the app's job; caching is ours.

Return `geocode-unavailable` only when both providers fail *and* the cache misses.

**Done when** provider tests run against recorded fixtures, the fallback path is tested by
failing the primary, and a cached second query issues no upstream request.

### 7. `POST /v1/routes/match` and elevation

Map matching proxies GraphHopper's `/match` endpoint with the `bike_balanced` profile,
returning our `Route` shape plus `matchedRatio` (matched distance ÷ original trace
distance). Phase 6's GPX import depends on this.

`POST /v1/elevation/profile` resolves elevations for arbitrary coordinates. Implement it
against the same SRTM cache the routing host holds, batching lookups; cap at 5000 points.

**Done when** matching a synthetic trace derived from a known route returns
`matchedRatio > 0.95`, and elevation of a known summit is within 15 m of its true value.

### 8. Database schema

Drizzle schema and migrations for the tables this phase and Phases 6/8 need. Create them
now so the shape is settled once:

```
users        id uuid pk, email citext unique, display_name, units, locale,
             default_preference, created_at, deleted_at

auth_identities  id uuid pk, user_id fk cascade,
             kind 'password'|'apple'|'google', provider_subject text null,
             password_hash text null, email citext null,
             email_verified bool, is_private_relay bool,
             created_at, last_used_at
             UNIQUE (kind, provider_subject)      -- an identity has one home
             UNIQUE (user_id, kind)               -- one identity per provider per account
saved_routes id uuid pk, user_id fk cascade, name, notes, favourite,
             waypoints jsonb, options jsonb, distance_m, ascent_m,
             preview_geometry geometry(LineString,4326), bbox geometry(Polygon,4326),
             created_at, updated_at
rides        id uuid pk, user_id fk cascade, client_id uuid,
             name, started_at, ended_at, distance_m, moving_duration_s, ascent_m,
             avg_speed_mps, max_speed_mps, bike_infra_ratio,
             track geometry(LineStringZ,4326), timestamps_ms bigint[],
             preview_geometry geometry(LineString,4326), created_at
             UNIQUE (user_id, client_id)          -- idempotent upload
             CHECK (array_length(timestamps_ms,1) = ST_NPoints(track))
```

`auth_identities` is created **now, in this phase**, even though Phase 8 implements the auth
that uses it. Modelling identities separately from users from the first migration is what
makes linkable sign-in methods possible without migrating live accounts later — see
[../adr/0007-auth-identities.md](../adr/0007-auth-identities.md).

GiST indexes on every geometry column; btree on `(user_id, created_at desc)` for both
listing queries. `preview_geometry` is `ST_SimplifyPreserveTopology(track, 0.00002)` so
listing rides never transfers full tracks.

The `UNIQUE (user_id, client_id)` constraint is what makes ride upload idempotent, and the
`CHECK` is what stops a track and its timestamps silently desynchronising — both are
load-bearing, not decoration.

**Done when** migrations apply cleanly, indexes exist (asserted by a test querying
`pg_indexes`), and the check constraint rejects a mismatched insert.

### 9. Saved routes and rides endpoints

Full CRUD per contract, with a `userId` currently taken from a stub auth guard that Phase 8
replaces with real JWT verification. Every query filters on `userId` — write the
cross-user access test now, in this phase, and never remove it.

Cursor pagination: base64 of `(createdAt, id)`, newest first, stable under insertion.

`gpx.service.ts` generates GPX 1.1 for both saved routes (as `<rte>` with waypoints, plus a
`<trk>` of the geometry) and rides (`<trk>` with `<time>` and `<ele>`), including the ODbL
attribution comment required by [../DATA-SOURCES.md](../DATA-SOURCES.md) §4. Validate output
against the GPX 1.1 XSD in a test.

`POST /v1/rides/sync` accepts a batch of client rides and applies them idempotently on
`clientId`, returning applied ids and conflicts.

**Done when** e2e tests cover CRUD, pagination stability, cross-user 404, GPX schema
validity, and double-upload idempotency.

### 10. Map style endpoint

`GET /v1/map/style/:variant` (`day` | `night`) returns the MapLibre style JSON with the tile
source URL injected from server config, cached at the edge with a short TTL and an ETag.

The app keeps a bundled copy as an offline fallback, but the served copy wins when reachable.
This is what lets tiles move — from the trial box's Caddy, to a CDN, to R2 — **without an app
release**. Bake the URL into the binary instead and every host change strands old installs on
the old endpoint for months.

**Done when** both variants serve valid style JSON, the tile URL comes from config, and a
config change is reflected without redeploying the app.

### 11. Cross-cutting

- **Redis** for the route and geocode caches, wired into Compose; the API degrades to
  no-cache (not to failure) when Redis is unavailable, proven by a test.
- **Rate limiting** per route group: routing 60/min, geocoding 120/min, writes 30/min;
  per-IP anonymous, per-user authenticated.
- **Health** extended to report GraphHopper reachability and the routable region list.
- **Observability**: pino JSON logs with request ids, OpenTelemetry traces around every
  upstream call, and a `/metrics` endpoint (route latency, cache hit ratio, upstream error
  rate) that Phase 10 scrapes.
- **OpenAPI** generated from the zod schemas and served at `/v1/docs`; a CI check fails if
  the spec drifts from the committed snapshot.

**Done when** all of the above are in place and the drift check is proven by a deliberate
schema change.

## Interfaces published by this phase

Every endpoint in API-CONTRACT §2 except `/v1/auth/*` and `/v1/me` (Phase 8), which return
`501` with a `not-implemented` problem until then. The stub auth guard reads a
`x-debug-user-id` header in non-production only — guarded by an env assertion that fails
startup if it is enabled in production.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | Custom model builder, stats, GPX, cursor codec, error mapping | Vitest |
| Integration | Repositories against real PostGIS | Testcontainers |
| E2E | Every endpoint against real GraphHopper + Postgres + Redis | Vitest + Compose in CI |
| Contract | Responses parse against `@velo/shared` schemas | Assertion in every e2e test |
| Load | `/routes/plan` p95 under 30 rps | k6 script, run manually, recorded |

Committed golden fixtures of real GraphHopper responses keep unit tests fast and make
upstream behaviour changes visible as diffs.

## Acceptance criteria

- [ ] Every non-auth endpoint in API-CONTRACT §2 is implemented and e2e tested.
- [ ] Every response validates against its `@velo/shared` schema in tests.
- [ ] `POST /v1/routes/plan` p95 ≤ 1.2 s for a 50 km request including stats.
- [ ] Requests with no modifiers take the CH path; modifier requests take LM — asserted.
- [ ] `RouteStats` matches the Phase 1 eval harness on shared fixtures (no drift).
- [ ] Cross-user access returns 404, not 403 or data.
- [ ] Ride upload is idempotent on `clientId` under a double-submit test.
- [ ] GPX output validates against the GPX 1.1 schema and carries ODbL attribution.
- [ ] Redis outage degrades to uncached responses, not errors.
- [ ] No GraphHopper or Photon error string is ever visible in an API response.
- [ ] The debug auth header cannot be enabled in a production config — startup asserts it.

## Risks

| Risk | Mitigation |
| --- | --- |
| Stats computation dominates response latency on long routes | Profile early; intervals are O(n) over points — avoid per-point geometry re-decoding; cache decoded geometry within a request |
| Photon public instance throttles development | Cache aggressively; add a local Photon to Compose as an optional profile; fail over to Nominatim under its rate limit |
| Schema decisions here block Phases 6/8 | Design all three tables now, in this phase, with those phases' plans open |
| GraphHopper response shape changes on upgrade | Golden fixtures make it a visible test diff rather than a production surprise |

## Exit criteria

Phase 4 can plan real routes and render real statistics. Phase 8 replaces the stub guard
with real auth without touching controllers. Phase 6 has ride endpoints ready to sync to.
