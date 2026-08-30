# API Contract

Canonical interface between `apps/mobile` and `apps/api`. Types live in
`packages/shared/src/` as TypeScript types **and** zod schemas; the API validates
requests with the zod schema, the app parses responses with the same schema. If this
document and the code disagree, that is a bug in one of them — fix both in one PR.

Base URL: `{API_BASE_URL}/v1` · Auth: `Authorization: Bearer <accessToken>` where required
· Errors: RFC 9457 `application/problem+json`.

---

## 1. Core types

```ts
/** GeoJSON order, always. [longitude, latitude] */
export type LonLat = [number, number] & { readonly __brand: 'LonLat' };

export type RoutePreference =
  | 'velo_first'   // touring: maximise signed-network distance
  | 'balanced'     // default
  | 'fastest'      // commuting
  | 'quiet'        // minimise traffic exposure
  | 'gravel';      // unpaved welcome

export type BikeNetwork = 'INTERNATIONAL' | 'NATIONAL' | 'REGIONAL' | 'LOCAL' | 'MISSING';
export type Surface = 'paved' | 'asphalt' | 'concrete' | 'gravel' | 'compacted'
  | 'ground' | 'dirt' | 'sand' | 'cobblestone' | 'other' | 'unknown';
export type RoadClass = 'CYCLEWAY' | 'PATH' | 'TRACK' | 'FOOTWAY' | 'PEDESTRIAN'
  | 'LIVING_STREET' | 'RESIDENTIAL' | 'UNCLASSIFIED' | 'TERTIARY' | 'SECONDARY'
  | 'PRIMARY' | 'TRUNK' | 'MOTORWAY' | 'OTHER';

export interface Waypoint {
  location: LonLat;
  /** User-facing label; echoed back unchanged. */
  name?: string;
  /** 'via' points may be reordered by optimisation; 'stop' points may not. */
  type?: 'stop' | 'via';
}

export interface RouteOptions {
  preference: RoutePreference;
  /** Softens gradient penalties and raises the speed model. */
  eBike?: boolean;
  /** Adds an average_slope penalty on top of the chosen preference. */
  avoidSteep?: boolean;
  avoidFerries?: boolean;
  /** Refuse unpaved surfaces regardless of preference. Ignored for `gravel`. */
  pavedOnly?: boolean;
  /** 0–3. Server may return fewer. */
  alternatives?: number;
  /** BCP 47. Drives instruction language. Default 'en'. */
  locale?: string;
}

export interface Instruction {
  /** Localised, ready to display and to speak. */
  text: string;
  distanceM: number;
  durationS: number;
  /** GraphHopper sign convention: -3..3 turns, 4 finish, 5 via, 6 roundabout, etc. */
  sign: number;
  streetName: string;
  /** [startIndex, endIndex] into RouteGeometry.coordinates */
  interval: [number, number];
  exitNumber?: number;
  /** Present when the rider must dismount (steps, pedestrian zone). */
  dismount?: boolean;
}

export interface RouteStats {
  /** 0–1. Share of distance on cycleway, signed network, or tagged bike lane. */
  bikeInfraRatio: number;
  /** Distance in metres keyed by value. Keys with 0 distance are omitted. */
  networkBreakdown: Partial<Record<BikeNetwork, number>>;
  roadClassBreakdown: Partial<Record<RoadClass, number>>;
  surfaceBreakdown: Partial<Record<Surface, number>>;
  /** Named signed routes traversed, e.g. [{ name: 'EuroVelo 6', distanceM: 18420 }] */
  namedRoutes: Array<{ name: string; network: BikeNetwork; distanceM: number }>;
  maxGradient: number;   // fraction, e.g. 0.11 == 11%
  steepDistanceM: number; // distance above 8% gradient
}

export interface RouteGeometry {
  type: 'LineString';
  /** [lon, lat, elevationM][] — elevation always present. */
  coordinates: Array<[number, number, number]>;
}

export interface Route {
  /** Stable within a response; used as a React key and for selection. */
  id: string;
  distanceM: number;
  durationS: number;
  ascentM: number;
  descentM: number;
  bbox: [number, number, number, number]; // minLon, minLat, maxLon, maxLat
  geometry: RouteGeometry;
  instructions: Instruction[];
  stats: RouteStats;
  /** Cumulative distance at each coordinate index; lets the app draw the profile cheaply. */
  cumulativeDistanceM: number[];
}
```

---

## 2. Endpoints

### `GET /v1/health`
`200 → { status: 'ok', version: string, routing: 'up' | 'degraded' | 'down', regions: string[] }`
Unauthenticated. `regions` lists routable region slugs, e.g. `['fr', 'be', 'nl']`.

### `GET /v1/geocode/search`
Query: `q` (≥2 chars, required), `lat`, `lon` (bias, optional), `limit` (default 8, max 20), `lang`.

```ts
200 → { results: Array<{
  id: string; name: string; label: string;   // label = full display string
  location: LonLat; kind: 'address'|'poi'|'street'|'city'|'region'|'other';
  countryCode?: string; distanceM?: number;  // present when biased
}> }
```
Cached 24 h keyed on `q|lat|lon|lang`, coordinates rounded to 3 dp.

### `GET /v1/geocode/reverse`
Query: `lat`, `lon` (required), `lang`. Returns the same result shape, `results.length ≤ 1`.

### `POST /v1/routes/plan`
```ts
Request: { waypoints: Waypoint[]; options: RouteOptions }   // 2 ≤ waypoints ≤ 25
200 → { routes: Route[]; attribution: string; computedAtMs: number }
422 → problem+json type "…/no-route-found" when no waypoint pair is connected
400 → "…/point-not-routable" with { pointIndex } when a waypoint is off-network
```
The API composes the GraphHopper custom model from `options`, requests
`details=bike_network,road_class,surface,smoothness,average_slope`, and computes `stats`.
Responses are cached 10 min keyed on a hash of the rounded request.

### `POST /v1/routes/match`
Snap a recorded or imported track to the network (GPX import, ride cleanup).
```ts
Request: { points: LonLat[]; timestampsMs?: number[]; preference?: RoutePreference }
200 → { route: Route; matchedRatio: number }   // matchedRatio < 0.8 ⇒ show a warning
```

### `POST /v1/elevation/profile`
```ts
Request: { coordinates: LonLat[] }   // ≤ 5000
200 → { elevationsM: number[]; ascentM: number; descentM: number }
```
Only needed for imported tracks lacking elevation; planned routes already carry it.

### `GET /v1/map/style/:variant`

`variant` is `day` | `night`. Returns a MapLibre style JSON with the tile source URL injected
from server config. Unauthenticated, `ETag`/`Cache-Control` for edge caching.

The app ships a bundled copy of each style as an offline fallback but prefers this endpoint
when reachable, so the tile host can change without an app release.

```
200 → application/json   (MapLibre style specification)
```

### Saved routes — authenticated
```
GET    /v1/saved-routes?cursor=&limit=          → { items: SavedRoute[]; nextCursor?: string }
POST   /v1/saved-routes                          → SavedRoute
GET    /v1/saved-routes/:id                      → SavedRoute
PATCH  /v1/saved-routes/:id                      → SavedRoute      // name, notes, favourite
DELETE /v1/saved-routes/:id                      → 204
GET    /v1/saved-routes/:id/gpx                  → 200 application/gpx+xml
```
```ts
interface SavedRoute {
  id: string; name: string; notes?: string; favourite: boolean;
  waypoints: Waypoint[]; options: RouteOptions;
  distanceM: number; ascentM: number; bbox: [number,number,number,number];
  /** Simplified to ~2 m tolerance for list rendering; re-plan for navigation. */
  previewGeometry: RouteGeometry;
  createdAtMs: number; updatedAtMs: number;
}
```

### Rides — authenticated
```
GET    /v1/rides?cursor=&limit=                  → { items: RideSummary[]; nextCursor?: string }
GET    /v1/rides/:id                             → Ride
POST   /v1/rides                                 → Ride            // create from a device recording
DELETE /v1/rides/:id                             → 204
GET    /v1/rides/:id/gpx                         → 200 application/gpx+xml
POST   /v1/rides/sync                            → { applied: string[]; conflicts: RideConflict[] }
```
```ts
interface RideSummary {
  id: string; clientId: string; name: string;
  startedAtMs: number; endedAtMs: number;
  distanceM: number; movingDurationS: number; ascentM: number;
  avgSpeedMps: number; maxSpeedMps: number;
  bbox: [number,number,number,number];
  bikeInfraRatio?: number;
}
interface Ride extends RideSummary { track: RouteGeometry; timestampsMs: number[]; }
```
`clientId` is a device-generated UUID; `POST /v1/rides` is **idempotent on `clientId`**, so
a retried upload after a flaky connection cannot duplicate a ride.

### Auth

Accounts support **multiple linked sign-in identities**: an email/password credential and
any number of OAuth providers, all resolving to one `User`. See
[adr/0007-auth-identities.md](adr/0007-auth-identities.md).

```
POST /v1/auth/register          { email, password }              → 202  // verification email sent
POST /v1/auth/login             { email, password }              → TokenPair
POST /v1/auth/verify-email      { token }                        → TokenPair
POST /v1/auth/resend-verification { email }                      → 202
POST /v1/auth/password/forgot   { email }                        → 202  // always 202
POST /v1/auth/password/reset    { token, newPassword }           → TokenPair
POST /v1/auth/oauth/:provider   { idToken, nonce? }              → OAuthAuthResult
POST /v1/auth/refresh           { refreshToken }                 → TokenPair
POST /v1/auth/logout            { refreshToken }                 → 204
```
```ts
type Provider = 'apple' | 'google';

interface TokenPair { accessToken: string; expiresInS: number; refreshToken: string; user: User }

/** OAuth sign-in either authenticates, or reports that linking is required. */
type OAuthAuthResult =
  | ({ outcome: 'signed_in' } & TokenPair)
  | { outcome: 'link_required'; linkChallenge: string; maskedEmail: string;
      existingMethods: Array<'password' | Provider> };
```

`link_required` is returned when the provider asserts a **verified** email that already
belongs to an account with different sign-in methods. The server does **not** link
automatically — the client must prove control of the existing account, then call
`POST /v1/me/identities/oauth/:provider` with the `linkChallenge`. Auto-linking on an email
match alone is an account-takeover vector and is never done.

`/v1/auth/register`, `/password/forgot` and `/resend-verification` always return `202`
regardless of whether the email exists, so the API cannot be used to enumerate accounts.

### Identities — authenticated

```
GET    /v1/me/identities                       → { identities: Identity[] }
POST   /v1/me/identities/oauth/:provider       { idToken, linkChallenge? }  → Identity
POST   /v1/me/identities/password              { password, currentPassword? } → Identity
PATCH  /v1/me/identities/password              { currentPassword, newPassword } → 204
DELETE /v1/me/identities/:id                   → 204
```
```ts
interface Identity {
  id: string;
  kind: 'password' | Provider;
  /** Email asserted by this identity. Null for Apple private-relay without email sharing. */
  email: string | null;
  emailVerified: boolean;
  /** True for Apple Sign in with "Hide My Email". */
  isPrivateRelay: boolean;
  createdAtMs: number; lastUsedAtMs: number | null;
}
```

Linking rules, enforced server-side:

- `POST /v1/me/identities/password` adds a password to a social-only account. It is the
  "and vice versa" direction — a user who started with Google can add a password later.
- `POST /v1/me/identities/oauth/:provider` adds a social provider to any account. When the
  provider identity is already attached to a *different* account, the request fails with
  `identity-already-linked`; the API never silently moves an identity between accounts.
- `DELETE /v1/me/identities/:id` refuses with `last-identity` when it would leave the
  account unreachable. A user must always retain at least one working sign-in method.
- One identity per provider per account.

### Account
```
GET    /v1/me     → User
PATCH  /v1/me     → User        // displayName, units, defaultPreference, locale
DELETE /v1/me     → 204         // hard delete within 30 days; required by both stores
```
```ts
interface User {
  id: string; email: string; displayName?: string;
  units: 'metric' | 'imperial'; locale: string;
  defaultPreference: RoutePreference; createdAtMs: number;
}
```

---

## 3. Conventions

- **Timestamps** are epoch milliseconds, integers, named `…AtMs`. No ISO strings on the wire.
- **Distances** are metres (`…M`), **durations** seconds (`…S`), **speeds** m/s (`…Mps`).
- **Pagination** is opaque-cursor, newest first: `?cursor=&limit=` → `{ items, nextCursor? }`.
- **Idempotency**: any client-generated write carries a client UUID and is idempotent on it.
- **Rate limits**: `429` with `Retry-After`. Per-IP for anonymous, per-user for authenticated.
- **Attribution**: every routing response carries `attribution`; the app is required to
  display it (see [DATA-SOURCES.md](DATA-SOURCES.md)).

## 4. Error catalogue

`type` values are relative to `https://velocarte.app/problems/`.

| `type` | HTTP | When |
| --- | --- | --- |
| `no-route-found` | 422 | Waypoints not connected on the cycling network |
| `point-not-routable` | 400 | A waypoint has no network edge within the snap radius |
| `outside-coverage` | 400 | Request falls outside an imported region |
| `too-many-waypoints` | 400 | > 25 waypoints |
| `routing-unavailable` | 503 | GraphHopper down or importing |
| `geocode-unavailable` | 503 | Upstream geocoder failed and no cache entry |
| `validation-failed` | 400 | zod rejection; `errors[]` carries field paths |
| `unauthorized` / `forbidden` | 401 / 403 | Auth |
| `not-found` | 404 | Unknown id or another user's resource |
| `rate-limited` | 429 | Throttled |
| `conflict` | 409 | Sync conflict; body carries the server version |
| `email-not-verified` | 403 | Password login before email verification |
| `invalid-credentials` | 401 | Wrong email or password — deliberately indistinguishable |
| `identity-already-linked` | 409 | That provider identity belongs to another account |
| `last-identity` | 409 | Unlinking would leave the account with no sign-in method |
| `link-challenge-invalid` | 401 | Missing, expired or wrong `linkChallenge` |
| `weak-password` | 400 | Fails the password policy; `errors[]` says how |
