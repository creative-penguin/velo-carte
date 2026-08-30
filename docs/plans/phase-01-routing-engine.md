# Phase 1 — Routing engine & cycling profiles

**Estimate:** 7–9 days · **Depends on:** Phase 0 · **Branch:** `phase-01-routing-engine`

## Goal

Stand up a self-hosted GraphHopper that routes cyclists onto véloroutes, greenways and
bike lanes, with five tunable profiles and — critically — an **evaluation harness that
turns route quality into a test suite**. At the end of this phase, "is the routing good?"
is answered by `pnpm eval:routes`, not by opinion.

This phase also produces the **development vector tiles** Phase 3 renders. Tiles and the
routing graph are built from the same extract in the same pipeline run, which is what makes
it structurally impossible for the map to show a path the router refuses to use — see
[../adr/0006-tiles.md](../adr/0006-tiles.md).

This is the highest-risk phase in the project. The product thesis lives or dies here.

## Entry criteria

- Phase 0 merged; Docker available with ≥ 8 GB RAM allocated.
- Read [../adr/0003-graphhopper.md](../adr/0003-graphhopper.md) and
  [../DATA-SOURCES.md](../DATA-SOURCES.md) §2 before writing a custom model.

## Deliverables

```
infra/graphhopper/
├── Dockerfile
├── config/config.yml                # profiles, encoded values, CH/LM
├── custom_models/
│   ├── velo_first.json  balanced.json  fastest.json  quiet.json  gravel.json
│   └── modifiers/ ebike.json  avoid_steep.json  paved_only.json  avoid_ferries.json
├── regions.yml                      # region slug → extract URL → bbox
├── scripts/ fetch-extracts.sh  import.sh  reimport.sh  named-routes-index.ts
├── eval/
│   ├── corridors.yml                # golden test corridors
│   ├── run-eval.ts                  # harness
│   └── baselines/<profile>.json     # committed baseline metrics
└── README.md
infra/tiles/
├── planetiler/ build.sh  velo-carte-profile.yml  schema.md
├── serve-dev.sh                     # static file server with HTTP range support
└── README.md                        # build times, output sizes
infra/pipeline.sh                    # extract → routing graph → tiles, one run
```

## Tasks

### 1. Pin the version and containerise

Pin an exact GraphHopper release (do not use `:latest`). Write a Dockerfile that runs the
web service against a mounted `data/` volume holding extracts, graph caches and the
elevation cache. Add the `graphhopper` service to `infra/docker-compose.yml`, replacing
the placeholder from Phase 0, with `JAVA_OPTS` memory settings and a healthcheck on
`/health`.

**Before writing any config, read the pinned version's own `docs/core/profiles.md` and
`docs/core/custom-models.md`.** GraphHopper's configuration format has changed across
majors; this plan describes intent, and the pinned docs describe syntax. Where they
conflict, the docs win — and record the difference under `## Deviations`.

**Done when** `docker compose up graphhopper` serves `/health` against a small extract.

### 2. Region configuration and extract pipeline

`regions.yml` lists v1.0 regions with their Geofabrik URLs and bounding boxes:
`fr` (France), `be`, `nl`, `lu`, `de`, `ch`, `at`. `scripts/fetch-extracts.sh` downloads
with `--continue`, verifies the `.md5`, and skips unchanged files. Development defaults to
a single small extract (`pays-de-la-loire`) so an import takes minutes, not hours.

**Region scope is the main memory dial**, and therefore the main hosting cost lever: the
trial deployment loads one country rather than all seven (see
[../DEPLOYMENT.md](../DEPLOYMENT.md) §2). Keep the active region set a config value with no
code path assuming more than one, so adding a country is a config change plus a rebuild.

**Done when** `./scripts/fetch-extracts.sh dev` fetches and verifies the dev extract, and
a documented one-liner switches to a full-country extract.

### 3. Encoded values and elevation

In `config.yml`, declare the encoded values every custom model and the API's statistics
need:

```
graph.encoded_values: bike_network, road_class, road_environment, surface, smoothness,
                      average_slope, max_slope, get_off_bike, bike_priority,
                      road_access, ferry_speed, mtb_rating, hike_rating, lit
graph.elevation.provider: srtm
graph.elevation.cache_dir: /data/elevation-cache
graph.elevation.dataaccess: MMAP
```

Elevation is not optional: ascent, the gradient penalties and the elevation profile all
depend on it, and enabling it later forces a full re-import.

**Done when** a `details=bike_network,road_class,surface,average_slope` request returns
populated intervals, and route responses carry non-zero `ascend`/`descend`.

### 4. The five custom models

The core of the phase. **Priority is clamped to `[0, 1]` — write demotions, never boosts.**
A model that tries `multiply_by: "1.5"` on priority is wrong, and GraphHopper will either
reject it or silently clamp it.

`velo_first.json` — the flagship. Intent: stay on signed networks even at real distance
cost.

```jsonc
{
  "distance_influence": 15,          // low ⇒ detours are cheap ⇒ will leave the direct line for a véloroute
  "priority": [
    { "if": "road_access == PRIVATE || road_access == NO", "multiply_by": "0" },
    { "if": "road_class == MOTORWAY || road_class == TRUNK", "multiply_by": "0" },

    // The véloroute preference: demote everything NOT on a signed network.
    { "if": "bike_network == MISSING",  "multiply_by": "0.35" },
    { "if": "bike_network == OTHER",    "multiply_by": "0.60" },
    { "if": "bike_network == LOCAL",    "multiply_by": "0.85" },
    { "if": "bike_network == REGIONAL", "multiply_by": "0.95" },
    // INTERNATIONAL and NATIONAL keep priority 1.0 — the target.

    // Physical infrastructure, applied on top.
    { "if": "road_class == PRIMARY",   "multiply_by": "0.15" },
    { "if": "road_class == SECONDARY", "multiply_by": "0.40" },
    { "if": "road_class == TERTIARY",  "multiply_by": "0.75" },

    // Comfort and safety.
    { "if": "get_off_bike",            "multiply_by": "0.20" },
    { "if": "surface == SAND || surface == MUD", "multiply_by": "0.15" },
    { "if": "surface == COBBLESTONE",  "multiply_by": "0.40" },
    { "if": "smoothness == VERY_BAD || smoothness == HORRIBLE", "multiply_by": "0.30" },
    { "if": "average_slope > 0.10",    "multiply_by": "0.50" }
  ],
  "speed": [
    { "if": "surface == GRAVEL || surface == COMPACTED", "multiply_by": "0.85" },
    { "if": "surface == GROUND || surface == DIRT",      "multiply_by": "0.70" },
    { "if": "get_off_bike", "limit_to": "5" }
  ]
}
```

The other four are the same shape with different aggression. Document the intended
behavioural difference at the top of each file as a comment:

| Model | `distance_influence` | Network demotion (`MISSING`) | Character |
| --- | --- | --- | --- |
| `velo_first` | 15 | 0.35 | Will detour several km to reach a signed route |
| `balanced` | 45 | 0.70 | Prefers infrastructure, refuses silly detours — **the default** |
| `fastest` | 90 | 0.90 | Nearly shortest-time, still refuses trunk roads and awful surfaces |
| `quiet` | 30 | 0.60 | Optimises traffic exposure by `road_class`, not network membership; heavy `PRIMARY`/`SECONDARY` demotion |
| `gravel` | 40 | 0.75 | Relaxes surface/smoothness demotions; demotes only high `mtb_rating` |

`modifiers/` hold fragments the API merges at request time: `ebike.json` (raises speed,
softens `average_slope`), `avoid_steep.json` (graduated `average_slope` demotion),
`paved_only.json` (`surface` not in the paved set → 0), `avoid_ferries.json`
(`road_environment == FERRY` → 0).

**Done when** all five load without error and each returns a distinguishably different
route for at least three of the eval corridors.

### 5. Profiles, CH and LM

Define one GraphHopper profile per custom model on the `bike` vehicle.

**Default to landmarks (LM) only; do not prepare CH.** CH shortcut edges dominate
GraphHopper's memory and five profiles multiply that, which directly sets the size of the
server we rent (see [../DEPLOYMENT.md](../DEPLOYMENT.md)). CH buys roughly 20–50 ms against
LM's 200–400 ms, against an 800 ms budget — and LM has to exist regardless, because the
request-time `eBike` and `avoidSteep` models are exactly what CH structurally cannot serve.
Preparing both means keeping a second, expensive copy of the graph to buy latency we are not
short of.

This is a hypothesis to test, not an assumption to ship: task 10 measures both configurations.
If LM p95 misses budget at full v1 scale, fall back to CH for `balanced` only — the default
preference and most traffic — and accept that memory. Record the outcome in
`infra/graphhopper/README.md`.

**Done when** all five profiles answer via LM, `ebike` merges its modifier correctly, and the
LM-vs-CH memory and latency comparison from task 10 is recorded.

### 6. Named-route index

`bike_network` gives the *tier* but not the *name*, and the app promises "22% on the
EuroVelo 6". Build `scripts/named-routes-index.ts`: parse the extract with an OSM PBF
reader, collect `type=route, route=bicycle` relations, and emit
`data/named-routes/<region>.json` mapping OSM way id → `{ name, ref, network }`, plus an
R-tree-indexed geometry file the API queries by route geometry.

Keep it a separate artefact rather than a GraphHopper patch: it rebuilds in minutes
alongside the graph and does not risk the routing build.

**Done when** the index is generated for the dev extract and a spot check confirms a way
on *La Loire à Vélo* resolves to `{ name: 'La Loire à Vélo', ref: 'EV6', network: 'ncn' }`.

### 7. The route-quality evaluation harness

**The most important deliverable in this phase.** Without it, model tuning is
unfalsifiable and every future change is a gamble.

`eval/corridors.yml` defines ≥ 25 golden corridors across the v1 regions, each with
coordinates, the profile under test, and asserted bounds:

```yaml
- id: nantes-angers-ev6
  description: EuroVelo 6 along the Loire — the canonical véloroute corridor
  from: [-1.5536, 47.2184]
  to:   [-0.5632, 47.4784]
  profile: velo_first
  assert:
    bikeInfraRatio: { min: 0.80 }
    networkShare: { NATIONAL_OR_BETTER: { min: 0.70 } }
    distanceM: { max: 135000 }        # vs ~110 km direct: detour budget
    maxGradient: { max: 0.09 }

- id: amsterdam-utrecht-commute
  profile: balanced
  assert:
    bikeInfraRatio: { min: 0.85 }
    durationS: { max: 5400 }

- id: urban-paris-crosstown
  profile: quiet
  assert:
    roadClassShare: { PRIMARY: { max: 0.05 }, TRUNK: { max: 0.0 } }
    bikeInfraRatio: { min: 0.55 }
```

Cover deliberately: long-distance touring on `icn`/`ncn`, cross-city commutes, rural areas
with no network at all (the router must still produce a sane quiet route, not a 3× detour),
river crossings, mountain approaches (gradient assertions), and at least two corridors
where the *wrong* answer is known — e.g. a fast arterial the router must refuse.

`eval/run-eval.ts` requests every corridor, computes the same statistics the API will
compute (share this code with `apps/api` via a small module so eval and production cannot
drift), asserts the bounds, and writes a report. It also diffs against
`eval/baselines/<profile>.json` and flags any corridor whose distance or infra ratio moved
> 5%, so an innocuous-looking model tweak cannot silently wreck a corridor.

Wire it as `pnpm eval:routes`. It runs in CI on any change under `infra/graphhopper/`
against the dev extract.

**Done when** all corridors pass, baselines are committed, and a deliberately sabotaged
custom model (e.g. `MISSING` demotion removed) makes the harness fail loudly.

### 8. Vector tile schema and build

The map has to show what the router optimises for, so the tile schema is designed around the
same encoded values the custom models use. Write `planetiler/velo-carte-profile.yml` emitting:

| Layer | Key attributes |
| --- | --- |
| `cycle_route` | `network` (icn/ncn/rcn/lcn), `ref`, `name`, `colour` — from `route=bicycle` relations |
| `cycleway` | `class` (track/lane/shared/path), `surface`, `smoothness`, `lit`, `segregated`, `oneway_bicycle` |
| `transportation` | Standard roads, plus `bicycle` access and `cycleway:*` side tags |
| `cycle_poi` | Repair stations, drinking water, bike shops, bike parking, rail stations |
| `contour` | 20 m contours from the same SRTM data the router uses |

Document the schema in `planetiler/schema.md`; Phase 3 authors styles against it and needs it
to be a stable contract rather than something read out of the build script.

`build.sh <region>` produces `out/<region>.pmtiles`. `serve-dev.sh` serves it over local HTTP
**with range request support** — PMTiles is entirely range requests, and a server without
them renders nothing while erroring in a way that looks like a style bug.

**Done when** the dev extract builds a verified archive (`pmtiles verify`), it renders in a
desktop MapLibre viewer with all cycling layers present, and build time and output size are
recorded in `infra/tiles/README.md`.

### 9. One pipeline, one extract

`infra/pipeline.sh <region>` runs extract fetch → routing import → tile build as a single
unit, so the graph and the tiles can never come from different data. Phase 7 and Phase 10
both build on this script rather than reimplementing the sequence.

Fail the whole run if either half fails; never publish tiles whose graph did not build.

**Done when** one command produces a matched graph and tile archive for the dev extract, and
a deliberately failed routing import aborts the tile build.

### 10. Performance and capacity measurement

Benchmark with a load script: 10 / 50 / 200 km requests, LM and CH, warm and cold. Record
in `infra/graphhopper/README.md`: p50/p95/p99 latency per profile, **serving RSS per region**,
import wall time and peak RAM, and graph cache size on disk.

Measure **LM-only against CH+LM** explicitly — the memory delta is what decides both the task 5
decision and the size of server Phase 10 rents. Measure serving and import memory separately:
import peaks higher, and knowing by how much is what justifies building off-box.

Phase 10 and [../DEPLOYMENT.md](../DEPLOYMENT.md) size the deployment from these numbers, so
measure honestly and note the hardware.

**Done when** the numbers are in the README and p95 for a 50 km `balanced` request is
≤ 800 ms on the dev host (leaving headroom under the 1.2 s end-to-end budget).

### 11. Import automation and reload

`scripts/import.sh <region>` imports an extract into a versioned graph directory;
`scripts/reimport.sh` refreshes extracts and rebuilds into a *new* directory, then flips a
symlink and restarts, so a rebuild never leaves routing unavailable. Document a rollback:
flip the symlink back.

**Done when** a reimport completes with less than 30 s of routing downtime and rollback is
demonstrated.

## Interfaces published by this phase

- GraphHopper HTTP on `GRAPHHOPPER_URL` with profiles
  `bike_velo_first | bike_balanced | bike_fastest | bike_quiet | bike_gravel`.
- Request-time custom model fragments in `custom_models/modifiers/`.
- `data/named-routes/<region>.json` + geometry index.
- A shared statistics module used by both `eval/` and (in Phase 2) the API.
- Measured latency and memory figures — the direct input to
  [../DEPLOYMENT.md](../DEPLOYMENT.md)'s instance sizing.
- **The eval harness doubles as a provider-migration test.** Running the same golden corridors
  against two backends and diffing the routes is how any engine or host change is proved safe —
  a hosted API, a different engine, or a move between hosting stages.
- **`out/<region>.pmtiles` plus `infra/tiles/planetiler/schema.md`** — the development tile
  archive and its layer contract, which Phase 3 styles against and Phase 7 publishes.
- `infra/pipeline.sh` — the single extract → graph → tiles run.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Config | Every custom model loads; every profile answers | Integration test in CI |
| Quality | 25+ golden corridors within asserted bounds | `pnpm eval:routes` |
| Regression | Baseline diff > 5% on any corridor fails | Harness baseline compare |
| Performance | p95 latency per profile per distance band | Benchmark script |
| Data | Named-route index resolves known EuroVelo ways | Unit test with a fixture |
| Tiles | `pmtiles verify` passes; all schema layers present at expected zooms | CI check |

## Acceptance criteria

- [ ] `docker compose up graphhopper` serves all five profiles against the dev extract.
- [ ] `pnpm eval:routes` passes all corridors and is wired into CI.
- [ ] `velo_first` returns ≥ 0.80 `bikeInfraRatio` on the long-distance touring corridors.
- [ ] `quiet` returns ≤ 5% `PRIMARY` and 0% `TRUNK` share on the urban corridors.
- [ ] Every profile refuses motorways and `bicycle=no` ways — asserted, not assumed.
- [ ] A sabotaged custom model fails the harness (the harness is proven to bite).
- [ ] p95 ≤ 800 ms for a 50 km `balanced` request under LM-only; figures recorded in the README.
- [ ] LM-only vs CH+LM measured for both serving RSS and latency; the decision recorded.
- [ ] Serving and import memory measured separately, per region.
- [ ] Elevation is enabled and routes carry ascent/descent.
- [ ] The dev extract builds a verified PMTiles archive containing every schema layer.
- [ ] `infra/pipeline.sh` produces a matched graph and tile archive in one run, and aborts
      the tile build if the routing import fails.
- [ ] Tile build time and output size are recorded in `infra/tiles/README.md`.
- [ ] Reimport with < 30 s downtime, plus a demonstrated rollback.

## Risks

| Risk | Mitigation |
| --- | --- |
| **Routes are technically correct but feel wrong to a rider** | The harness catches regressions, not bad taste. Budget one full day for a cyclist to ride or inspect 10 real routes and file corridors for what they disliked. Do not skip this — it is the only source of ground truth for taste |
| `bike_network` coverage is thinner than assumed | Measure it: add a harness metric reporting network coverage per region. If a region is below threshold, the app must not offer `velo_first` there |
| Import RAM exceeds the dev machine | Start with `pays-de-la-loire`; measure before attempting a country; use `datareader.dataaccess=MMAP` |
| Config syntax drift between GraphHopper majors | Pin the version; read the pinned docs first; record differences under `## Deviations` |
| Eval and production statistics diverge | Share one module between `eval/` and the API — enforced by an import lint rule |
| Tile build lengthens this phase and delays Phase 3 | Build only the small dev extract here; country-scale builds belong to Phase 7. Sequence the tile task early in the phase so Phase 3 is unblocked while model tuning continues |
| Planetiler schema churn breaks Phase 3 styles | `schema.md` is a published contract; change it in a PR that updates the styles too |

## Exit criteria

Phase 2 can build the routing module against a running engine with known profile names,
known custom-model composition rules, and a statistics module it can import directly.

Phase 3 can render real vector tiles from day one and author its cycling cartography against
the published schema, rather than developing on a raster stack it will later throw away.
