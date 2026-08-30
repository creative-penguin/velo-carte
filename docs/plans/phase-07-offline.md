# Phase 7 — Offline maps & region packs

**Estimate:** 5–7 days · **Depends on:** Phase 3 (parallel with 4–6) · **Branch:** `phase-07-offline`

## Goal

Make the map work where the network does not — which, for cycle touring, is most of the
interesting places. Scale Phase 1's tile build from one development extract to the full v1
region set, publish it to production hosting, and add a region download manager with honest
size estimates and reliable resumable downloads, plus route caching so a planned route stays
navigable with no signal.

The tile *pipeline* and the *cartography* already exist and are proven — Phase 1 built them
and Phase 3 has been rendering against them since its first day. This phase is about
**offline and scale**, not about tiles working at all.

**Scope discipline:** this phase delivers offline *map display* and *cached routes*.
Offline *routing* (an on-device engine) is explicitly v1.1. Do not start it here — see
Risk R7 in the action plan.

## Entry criteria

- Phase 1 merged: `infra/tiles/planetiler/` build, the published layer schema, and
  `infra/pipeline.sh`.
- Phase 3 merged: map and both styles, validated on a device against the development archive.
- Object storage with a CDN available (or a documented local stand-in for development).

## Deliverables

```
infra/tiles/
├── publish.sh                    # PMTiles → object storage + CDN invalidation
├── regions.yml                   # curated offline region catalogue
└── README.md                     # extended: build times, sizes, costs per region
apps/mobile/src/features/offline/
├── screens/     OfflineRegionsScreen.tsx  RegionPickerScreen.tsx
├── components/  RegionCard.tsx  DownloadProgress.tsx  StorageUsageBar.tsx
├── engine/      offlineManager.ts  regionEstimator.ts  downloadQueue.ts
│                tileCache.ts  routeCache.ts
└── state/       offlineStore.ts
```

## Tasks

### 1. Scale the tile build to the v1 region set

Phase 1's `infra/tiles/planetiler/` build runs against one small development extract. Extend
it to the full v1 region set (`fr`, `be`, `nl`, `lu`, `de`, `ch`, `at`) through
`infra/pipeline.sh`, so tiles and routing graphs continue to come from the same extracts in
the same run — the invariant Phase 1 established, now at scale.

Country-sized builds surface problems a small extract does not: memory ceilings, multi-hour
runtimes, and zoom levels whose output size is unacceptable. Measure each region's build time,
peak RAM and archive size, and record them in `infra/tiles/README.md`; Phase 10 sizes
infrastructure and cost from these numbers.

**Done when** every v1 region builds reproducibly and verifiably (`pmtiles verify`), with
build time, peak RAM and output size recorded per region.

### 2. Production serving

Publish per-region PMTiles archives to object storage behind a CDN with correct CORS and
**HTTP range request support** — PMTiles is entirely range requests, and a misconfigured CDN
renders an empty map with no error. Version each archive (`<region>-<yyyymmdd>.pmtiles`),
keep the previous version for rollback, and expose a version endpoint so the app can detect
staleness.

Point staging and production at the CDN; development continues to use `serve-dev.sh`. The
styles do not change between environments — only the source URL does, which is why this is a
config task rather than a cartography task.

`publish.sh` uploads and invalidates. Validate both styles against the CDN-served archives on
a device before switching staging over.

**Done when** the app renders CDN-served tiles in both styles on both platforms, range
requests are confirmed working, and a version rollback is demonstrated.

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

Schedule `infra/pipeline.sh` as a weekly job across every v1 region, so extracts, routing
graphs and tiles are always rebuilt together and never diverge. Document the runbook,
including how long a full rebuild takes per region and what to do when it fails halfway —
the answer must never be "publish the tiles anyway".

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

- [ ] Every v1 region builds reproducibly and verifiably; times, RAM and sizes recorded.
- [ ] Tiles and routing graphs come from the same extract in the same pipeline run.
- [ ] The app renders CDN-served tiles in both styles on both platforms; range requests confirmed.
- [ ] A tile version rollback is demonstrated.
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
| Country-scale builds hit memory or time ceilings a dev extract never showed | Measure per region in task 1; build weekly, not on demand; if a region will not build, ship it as sub-region archives |
| Offline pack API limits (max tiles per pack) | Test the limit early; split large regions into sub-packs; cap custom areas |
| Downloads consume unexpected mobile data | Wi-Fi-only by default; estimate before starting; hard confirmation over 500 MB |
| CDN misconfigured for range requests | Verify explicitly before switching staging; the failure renders an empty map with no error and wastes hours if mistaken for a style problem |
| Tiles and routing graph diverge | `infra/pipeline.sh` from Phase 1 — one extract, one run, enforced by the script rather than by convention |
| Scope creep into offline routing | Explicitly out of scope. If it comes up, write it into the v1.1 backlog and move on |

## Exit criteria

The app is genuinely usable without a network for map display, cached plans and navigation.
Production tile hosting is live for every v1 region.
