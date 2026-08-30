# Architecture

## 1. System overview

```
┌──────────────────────────────┐
│  Expo app (iOS / Android)    │
│  expo-router · MapLibre RN   │
│  TanStack Query · Zustand    │
│  SQLite (offline) · SecureStore│
└───────────────┬──────────────┘
                │ HTTPS, JSON, bearer JWT
                ▼
┌──────────────────────────────┐        ┌─────────────────────────┐
│  NestJS API (BFF)            │───────▶│ GraphHopper (self-host) │
│  routing · geocoding · rides │        │ bike custom models      │
│  auth · sync · stats         │◀───────│ + SRTM elevation        │
└───────┬──────────────┬───────┘        └─────────────────────────┘
        │              │
        ▼              ▼
┌───────────────┐  ┌──────────────────┐
│ PostgreSQL 16 │  │ Photon geocoder  │
│  + PostGIS    │  │ (self-host/proxy)│
└───────────────┘  └──────────────────┘

        Tiles: PMTiles on object storage + CDN (MapLibre style)
```

The mobile app has exactly two network dependencies: **our API** and **our tile CDN**.
Everything else is server-side. This is what makes rate limits, key rotation and
provider swaps possible without an app release.

## 2. Repository layout

A pnpm workspace monorepo.

```
velo-carte/
├── apps/
│   ├── mobile/                 # Expo app
│   │   ├── app/                # expo-router routes
│   │   ├── src/
│   │   │   ├── components/     # presentational
│   │   │   ├── features/       # planning/, navigation/, rides/, offline/, account/
│   │   │   ├── lib/            # api client, geo utils, storage, i18n
│   │   │   ├── hooks/
│   │   │   └── theme/
│   │   ├── assets/
│   │   └── app.config.ts
│   └── api/                    # NestJS
│       └── src/
│           ├── modules/        # routing/ geocoding/ elevation/ rides/ routes/ auth/ users/ health/
│           ├── db/             # drizzle schema + migrations
│           ├── common/         # guards, interceptors, filters, cache
│           └── main.ts
├── packages/
│   ├── shared/                 # TS types + zod schemas shared by app and api
│   └── geo/                    # pure geo helpers (polyline, haversine, bearing, GPX)
├── infra/
│   ├── graphhopper/            # Dockerfile, config.yml, custom models, import scripts
│   ├── tiles/                  # planetiler build + PMTiles publish
│   ├── docker-compose.yml      # local full stack
│   └── deploy/                 # production compose, Caddy, backup/restore, runbooks
├── docs/
└── .github/workflows/
```

## 3. Technology decisions

| Concern | Choice | Why (short) | ADR |
| --- | --- | --- | --- |
| App framework | Expo SDK 57 (RN 0.86), custom dev client | Fastest RN path; EAS Build/Update/Submit; native modules require a dev client, not Expo Go | [0001](adr/0001-expo-react-native.md) |
| Map renderer | `@maplibre/maplibre-react-native` v11 | Open source, vector tiles, offline pack API, no Mapbox billing/token | [0002](adr/0002-maplibre.md) |
| Routing engine | Self-hosted **GraphHopper** | Only mature OSS engine whose custom models expose `bike_network` as a first-class encoded value — exactly the véloroute preference we need, tunable without recompiling | [0003](adr/0003-graphhopper.md) |
| Backend | NestJS 11 | Required by brief; modules/DI map cleanly onto the domain | — |
| Database | PostgreSQL 16 + PostGIS 3 | Geometry columns for routes/rides; spatial queries for "routes near me" | [0004](adr/0004-postgis-drizzle.md) |
| ORM | Drizzle ORM + drizzle-kit | First-class `geometry` column type, SQL-shaped, plain migrations | [0004](adr/0004-postgis-drizzle.md) |
| Geocoding | Photon (self-hosted), Nominatim fallback | Photon is typo-tolerant and built for autocomplete; both proxied and cached by the API | [0005](adr/0005-geocoding.md) |
| Tiles | Planetiler → PMTiles on object storage + CDN | Self-hosted from the first build, in every environment; built from the same extract as the routing graph | [0006](adr/0006-tiles.md) |
| Server state | TanStack Query v5 | Caching, retries, offline persistence |  — |
| Client state | Zustand | Navigation session is a state machine, not server state | — |
| Local storage | expo-sqlite (rides, tracks), MMKV (prefs), SecureStore (tokens) | Tracks are append-heavy row data; prefs are hot key/value | — |

## 4. The routing preference model

The product promise lives here. GraphHopper assigns each edge a weight:

```
edge_weight = edge_distance / (speed × priority) + edge_distance × distance_influence + turn_penalty
```

We shape **`priority`**. A critical constraint that agents get wrong: **GraphHopper
clamps priority to `[0, 1]`**. You cannot boost a good road above 1 — you *penalise*
everything that is not the road you want. Every custom model below is therefore written
as a set of demotions.

`bike_network` is derived by GraphHopper from OSM `route=bicycle` relation membership:

| `bike_network` | OSM `network=` | Real-world meaning |
| --- | --- | --- |
| `INTERNATIONAL` | `icn` | EuroVelo |
| `NATIONAL` | `ncn` | e.g. France's *Véloroutes nationales*, NL LF-routes, UK NCN |
| `REGIONAL` | `rcn` | Regional véloroutes, German *Radfernwege* |
| `LOCAL` | `lcn` | Municipal cycle networks |
| `MISSING` | — | Not part of any signed cycle route |

Five shipped profiles, each a custom model file in `infra/graphhopper/custom_models/`:

| Preference | Intent | Dominant demotions |
| --- | --- | --- |
| `velo_first` | Touring. Stay on signed networks even at a distance cost | Heavy demotion of `bike_network == MISSING`; low `distance_influence` so detours are cheap |
| `balanced` | Default. Good infrastructure without silly detours | Moderate network demotion; demote `road_class` PRIMARY/SECONDARY |
| `fastest` | Commuting under time pressure | Light demotions; high `distance_influence`; still refuses trunk/motorway |
| `quiet` | Traffic avoidance above all | Demote by `road_class` and lack of separation; strong `get_off_bike` penalty |
| `gravel` | Unpaved welcome | Relax `surface`/`smoothness` demotions; demote only the worst `mtb_rating` |

Two orthogonal modifiers layer on top at request time: **e-bike** (raises the speed model
and softens gradient penalties) and **avoid steep** (penalises `average_slope`).

Route quality is a **test suite**, not an opinion — see `infra/graphhopper/eval/` and
Phase 1. Golden corridors assert things like "Nantes → Angers routes ≥ 80% on
`bike_network != MISSING`" and fail CI when a model change regresses them.

## 5. Infrastructure statistics

The app's headline UI element — "68% on bike infrastructure" — is computed in the API,
not the app. GraphHopper returns per-edge `details` for requested encoded values as
`[fromIdx, toIdx, value]` intervals over the geometry. The routing module converts those
intervals to distance-weighted percentages for `bike_network`, `road_class`, `surface`
and `smoothness`, and derives a single `bikeInfraRatio` = share of distance on
`road_class == CYCLEWAY` **or** `bike_network != MISSING` **or** a tagged cycle lane.

Always request details explicitly; they are not returned by default.

## 6. Environments

| Env | Routing | Tiles | Geocoding | DB |
| --- | --- | --- | --- | --- |
| local | Docker GraphHopper, one small extract (e.g. Pays de la Loire) | Own PMTiles, same extract, served locally | Public Photon | Docker Postgres/PostGIS |
| **Stage 0 — trial** | Same containers on **one Hetzner box**, one country loaded | Own PMTiles served by Caddy behind Cloudflare | Public Photon, proxied and cached | Postgres container, nightly encrypted dumps off-box |
| **Stage 1 — launch** | EC2 GraphHopper, Fargate API | Own PMTiles on S3 + CloudFront | Self-hosted Photon | RDS + PITR |
| **Stage 2 — growth** | Region-sharded routing behind the gateway | PMTiles on Cloudflare R2 | Self-hosted Photon | RDS Multi-AZ |

Stage 0 is what Phase 10 builds; Stages 1 and 2 are designed with explicit triggers in
[DEPLOYMENT.md](DEPLOYMENT.md). The application is identical across all of them — the routing
engine sits behind `RoutingProvider`, and the map style is served from the API rather than
bundled, so hosts can change without an app release.

**One extract, one run.** In every environment, the routing graph and the map tiles are
built from the same OSM extract by the same pipeline (`infra/pipeline.sh`). This makes it
structurally impossible for the map to show a path the router refuses to use — a divergence
that is maddening mid-ride and expensive to debug after the fact.

## 7. Cross-cutting rules

- **Coordinate order.** All wire formats and internal geometry use GeoJSON order
  `[longitude, latitude]`. The only place `lat, lon` appears is in query strings that
  mirror an upstream API, and it is converted at the boundary. Mis-ordering coordinates
  is the single most common bug in this domain — `packages/geo` exports branded
  `LonLat` types to make it a compile error.
- **Units.** SI internally, always: metres, seconds, m/s. Imperial is a presentation
  concern applied at the last moment in the app.
- **Errors.** The API returns RFC 9457 `application/problem+json`. The app maps `type`
  URIs to localised messages; it never shows a raw server string.
- **Versioning.** All routes under `/v1`. Breaking a response shape means `/v2`, because
  old app binaries live for months.
- **Telemetry.** No location data leaves the device except as an explicit route request
  or a ride the user chose to sync. This is a stated privacy property, so it is enforced
  by a test in Phase 9.
