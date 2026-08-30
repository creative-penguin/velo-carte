# Phase 7 — Offline maps & region packs

**Estimate:** 6–8 days · **Depends on:** Phase 3 (parallel with 4–6) · **Branch:** `phase-07-offline`

## Goal

Make the map work where the network does not — which, for cycle touring, is most of the
interesting places. Build the production vector tile pipeline, switch the app from dev
raster tiles to our own PMTiles, and add a region download manager with honest size
estimates and reliable resumable downloads.

**Scope discipline:** this phase delivers offline *map display* and *cached routes*.
Offline *routing* (an on-device engine) is explicitly v1.1. Do not start it here — see
Risk R7 in the action plan.

## Entry criteria

- Phase 3 merged: map, styles authored against the vector schema, `USE_VECTOR_TILES` flag.
- Object storage with a CDN available (or a documented local stand-in for development).

## Deliverables

```
infra/tiles/
├── planetiler/  build.sh  velo-carte-profile.yml  schema.md
├── publish.sh                    # PMTiles → object storage + CDN invalidation
└── README.md                     # build times, sizes, costs per region
apps/mobile/src/features/offline/
├── screens/     OfflineRegionsScreen.tsx  RegionPickerScreen.tsx
├── components/  RegionCard.tsx  DownloadProgress.tsx  StorageUsageBar.tsx
├── engine/      offlineManager.ts  regionEstimator.ts  downloadQueue.ts
│                tileCache.ts  routeCache.ts
└── state/       offlineStore.ts
```

## Tasks

### 1. Vector tile build

Planetiler with a custom profile emitting the layers our styles need. Beyond a standard
basemap schema, the profile must carry the cycling attributes the app's cartography depends
on — this is the whole reason for building our own tiles rather than using a generic basemap:

| Layer | Key attributes |
| --- | --- |
| `cycle_route` | `network` (icn/ncn/rcn/lcn), `ref`, `name`, `colour` — from `route=bicycle` relations |
| `cycleway` | `class` (track/lane/shared/path), `surface`, `smoothness`, `lit`, `segregated`, `oneway_bicycle` |
| `transportation` | Standard roads, plus `bicycle` access and `cycleway:*` side tags |
| `cycle_poi` | Repair stations, drinking water, bike shops, bike parking, rail stations |
| `contour` | 20 m contours from SRTM (touring riders read terrain) |

Build from the **same Geofabrik extracts as the routing graph**, in the same pipeline run.
If the tiles and the graph come from different extracts, the map will show a path the router
refuses to use, and that mismatch is maddening mid-ride.

`build.sh <region>` produces `out/<region>.pmtiles`; `publish.sh` uploads and invalidates.

**Done when** a country builds reproducibly, the archive is verified with `pmtiles verify`,
and build time, output size and cost are recorded in the README.

### 2. Serving and style switch

Publish PMTiles to object storage behind a CDN with correct CORS and range-request support
(PMTiles is entirely HTTP range requests — without them nothing renders). Front it with a
stable URL per region and a `styles/velo-carte-{day,night}.json` referencing it.

Flip `USE_VECTOR_TILES` on in the app, validate both styles against the real tiles, and fix
the cartography differences the raster dev tiles were hiding.

**Done when** the app renders our vector tiles in both styles, all cycling layers display as
designed, and no request goes to CyclOSM or OSM public tiles in a non-dev build.

### 3. Region model

Offline regions are not arbitrary rectangles: a rider wants "Brittany" or "the Loire
Valley", not a bbox they drew. Define a curated region catalogue served by the API
(`GET /v1/offline/regions`) with slug, display name, bbox/polygon, zoom range and estimated
size, plus a "custom area" option where the rider draws a box on the map.

Zoom policy: z0–z14 for the whole region (enough to navigate and see the network), z15–z16
only within a corridor around downloaded routes. Downloading z16 across a whole country
would be tens of gigabytes; this is the difference between a feature people use and one they
abandon at the size estimate.

**Done when** the catalogue is served, custom areas can be drawn, and estimates are within
20% of actual download size — measured, not guessed.

### 4. Download manager

`offlineManager.ts` over MapLibre's offline pack API:

- Queue with configurable concurrency; pause, resume, cancel; automatic resume after an
  app restart.
- Progress: bytes, tiles, percentage, ETA.
- Wi-Fi-only toggle (default on) — a rider who burns their roaming allowance on tiles will
  not forgive it.
- Disk-space check before starting, with a clear failure when space runs out mid-download.
- Retry with backoff on network errors; distinguish "no network" from "server error" in the UI.
- Storage management: per-region usage, an update check when a region is older than 30 days,
  and eviction of the least recently used region when space is tight — always with consent,
  never silently.

**Done when** downloads survive app restarts, airplane-mode interruptions and low-space
conditions, resuming correctly from each.

### 5. Offline UX

`OfflineRegionsScreen` lists downloaded regions with size, download date, staleness and
actions. `RegionPickerScreen` browses the catalogue or draws a custom area, always showing
the size estimate *before* the download starts.

Elsewhere in the app, offline needs to be legible rather than mysterious:
- A subtle indicator when the visible map area is covered offline.
- A prompt offering to download the region covering a newly planned route.
- A clear banner when panning outside downloaded coverage while offline, rather than an
  empty grey map with no explanation.

**Done when** the flows work end to end and offline coverage is always visible to the user.

### 6. Route caching

`routeCache.ts` persists planned routes with their full geometry, instructions and stats to
SQLite, keyed by waypoints + options. A cached route is fully navigable offline: Phase 5's
snapping, maneuvers and progress need no network at all — only *rerouting* does.

Cache the last 50 planned routes plus every saved route. When navigation goes off-route
offline, Phase 5's existing degradation applies: keep the original route, show the banner,
retry on reconnect.

Prefetch policy: when a rider downloads a region, also cache the routes they have saved
within it.

**Done when** a route planned online is fully navigable in airplane mode, with voice, from a
cold app start.

### 7. Offline-first data layer

Configure TanStack Query's persister over MMKV: geocoding results (24 h), the region
catalogue (7 d), planned routes (30 d). Establish a consistent staleness convention across
the app — cached data is shown with an "offline, last updated X" affordance rather than
being hidden or presented as live.

**Done when** the app is fully browsable in airplane mode after a warm session: rides,
saved routes, cached plans and the offline map all work.

### 8. Pipeline operations

Weekly rebuild of extracts → routing graph → tiles, as one job, so they never diverge.
Version each region (`<region>-<yyyymmdd>.pmtiles`), keep the previous version for rollback,
and expose a version endpoint so the app can detect staleness. Document the runbook,
including how long a full rebuild takes and what to do when it fails halfway.

**Done when** the pipeline runs end to end unattended and a rollback is demonstrated.

### 9. Localisation

Offline strings in all three locales, including locale-aware file-size formatting and region
names served from the API in the requested language.

**Done when** the offline flow is fully usable in all three locales.

## Interfaces published by this phase

- `GET /v1/offline/regions` — catalogue with sizes and versions (added to the API here).
- `offlineManager` — download control, consumed by settings and the route-download prompt.
- `routeCache` — used by Phases 4 and 5 for offline plans and navigation.
- Production tile URLs and styles.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | Size estimation, queue state machine, eviction policy | Jest |
| Integration | Download interrupted by kill, airplane mode, disk-full | Device tests |
| Verification | `pmtiles verify` on every build; style lint against real tiles | CI |
| Accuracy | Estimated vs actual size within 20% across 5 regions | Measured, recorded |
| E2E | Download region → airplane mode → plan cached route → navigate | Maestro + manual |
| Field | A ride in a genuine no-signal area | Manual report |

## Acceptance criteria

- [ ] Vector tiles build reproducibly from the same extract as the routing graph.
- [ ] The app renders our PMTiles in day and night styles with all cycling layers.
- [ ] **No production build requests CyclOSM or OSM public tiles** — asserted by a config test.
- [ ] Region downloads pause, resume, survive restarts, and handle disk-full gracefully.
- [ ] Size estimates are within 20% of actual, measured across 5 regions.
- [ ] Wi-Fi-only downloading is the default and is honoured.
- [ ] A cached route is navigable in airplane mode from a cold start, with voice.
- [ ] Offline coverage is always visible; panning outside it explains itself.
- [ ] The weekly pipeline runs unattended; rollback is demonstrated.
- [ ] Storage usage is visible per region with consented eviction.

## Risks

| Risk | Mitigation |
| --- | --- |
| Tile builds are slow and expensive | Measure per-region time and cost in task 1; build weekly, not on demand; start with 3 regions |
| Offline pack API limits (max tiles per pack) | Test the limit early; split large regions into sub-packs; cap custom areas |
| Downloads consume unexpected mobile data | Wi-Fi-only by default; estimate before starting; hard confirmation over 500 MB |
| Tiles and routing graph diverge | One pipeline, one extract, one run — enforced by the build script, not by convention |
| Scope creep into offline routing | Explicitly out of scope. If it comes up, write it into the v1.1 backlog and move on |

## Exit criteria

The app is genuinely usable without a network for map display, cached plans and navigation.
Production tile hosting is live and the public-endpoint dependency is gone.
