# Vélo Carte — Action Plan

Version 1.0 · Owner: project lead · Status: approved for execution

---

## 1. Product definition

**Vélo Carte** is a cross-platform (iOS + Android) mobile navigation app for cyclists.
Its differentiator is not "a map with a bike layer" — it is a **router that actively
prefers dedicated cycling infrastructure**: signed véloroutes and EuroVelo corridors,
voies vertes / greenways, segregated cycle tracks, and painted bike lanes, in that
rough order of preference, falling back to quiet residential streets before it will
route a rider onto an arterial road.

### Target user

Three riding modes, one app:

| Mode | User need | Routing bias |
| --- | --- | --- |
| **Touring** | Multi-day, follow signed routes, avoid traffic entirely | Maximise time on `icn`/`ncn`/`rcn` networks; accept detours |
| **Commuting** | Get to work safely and predictably | Balance safety and time; avoid unlit paths and unpaved surfaces |
| **Leisure** | A pleasant loop out and back | Prefer greenways and low-gradient, scenic, traffic-free routes |

### v1.0 scope (what ships)

1. Search a destination, plan a route with waypoints.
2. Choose a routing preference (Véloroute-first / Balanced / Fastest / Quiet / Gravel).
3. See route alternatives with an **infrastructure breakdown** — "68% on bike
   infrastructure, 22% on the EuroVelo 6, 10% on shared roads" — plus an elevation profile.
4. Turn-by-turn navigation with voice guidance, off-route detection and rerouting.
5. Record the ride; see distance, time, ascent, average speed; export GPX.
6. Import a GPX and navigate it.
7. Download offline map regions for the map display.
8. Optional account — email/password, Google or Apple, linkable in either direction — to
   sync saved routes and ride history across devices.
9. Full localisation in **English (default), French and German**.

### Explicitly out of scope for v1.0

Social feed, segment leaderboards, live tracking/beacon sharing, turn-by-turn on a
paired bike computer, crowd-sourced hazard reporting, subscription billing, Strava
sync. Each is a candidate for v1.1+; none is allowed to grow the v1.0 critical path.

### Non-negotiable quality bars

- Route request p95 ≤ **1.2 s** server-side for a 50 km request.
- Map interaction sustains **≥ 55 fps** on a mid-range Android device (Pixel 6a class).
- Navigation runs **4 hours with the screen on** without the app being killed, and
  survives backgrounding without losing the recorded track.
- The app must degrade gracefully to a usable state with **no network**, once a region
  and route are cached.
- **Every user-facing string is localised in English, French and German** from the phase
  that introduces it. i18n infrastructure lands in Phase 0 and is lint-enforced thereafter;
  Phase 9 audits rather than retrofits. See [I18N.md](I18N.md).

---

## 2. Architecture in one paragraph

An Expo React Native app renders MapLibre vector tiles and talks **only** to our NestJS
API. The API is a backend-for-frontend: it composes GraphHopper custom models from a
user's preference, proxies and caches geocoding, computes the infrastructure statistics
the app displays, and owns all user data in PostgreSQL/PostGIS. GraphHopper runs
self-hosted against a Geofabrik OSM extract with SRTM elevation, exposing several
cycling profiles built on the `bike_network`, `road_class`, `surface` and `smoothness`
encoded values. Nothing in the mobile app holds a third-party API key.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design, [I18N.md](I18N.md) for the
localisation strategy, [DEPLOYMENT.md](DEPLOYMENT.md) for how it is hosted and what it costs,
and [adr/](adr/) for why each major choice was made.

---

## 3. Phase map

Eleven phases. Phases marked **parallel-safe** may be worked concurrently by separate
agents once their dependencies are met.

```
P0 Foundations
 ├─> P1 Routing engine (GraphHopper)  ─┐
 ├─> P2 Backend API (NestJS)  <────────┘
 └─> P3 Mobile shell + map      (parallel with P1/P2 after contracts are frozen)
                │
                ├─> P4 Route planning UX      (needs P2 + P3)
                │      └─> P5 Turn-by-turn navigation
                │             └─> P6 Ride recording, history, GPX
                ├─> P7 Offline maps            (parallel-safe after P3)
                └─> P8 Accounts + sync         (parallel-safe after P2)
                        │
                        └─> P9 Quality: tests, a11y, i18n, performance
                               └─> P10 Release + operations
```

| # | Phase | Plan | Est. | Depends on |
| --- | --- | --- | --- | --- |
| 0 | Foundations & monorepo scaffold | [phase-00](plans/phase-00-foundations.md) | 3–4 d | — |
| 1 | Routing engine, cycling profiles & tile build | [phase-01](plans/phase-01-routing-engine.md) | 7–9 d | P0 |
| 2 | Backend API (NestJS + PostGIS) | [phase-02](plans/phase-02-backend-api.md) | 8–10 d | P0, P1 |
| 3 | Mobile app shell & map | [phase-03](plans/phase-03-mobile-shell.md) | 6–8 d | P0, P1 tiles |
| 4 | Search & route planning UX | [phase-04](plans/phase-04-route-planning.md) | 8–10 d | P2, P3 |
| 5 | Turn-by-turn navigation | [phase-05](plans/phase-05-navigation.md) | 10–12 d | P4 |
| 6 | Ride recording, history & GPX | [phase-06](plans/phase-06-rides-and-gpx.md) | 6–8 d | P5 |
| 7 | Offline maps & region packs | [phase-07](plans/phase-07-offline.md) | 5–7 d | P1, P3 |
| 8 | Accounts (password + social), sync & settings | [phase-08](plans/phase-08-accounts-sync.md) | 6–8 d | P2 |
| 9 | Quality: testing, a11y, i18n, perf | [phase-09](plans/phase-09-quality.md) | 8–10 d | P4–P8 |
| 10 | Release & operations (single-box deploy) | [phase-10](plans/phase-10-release-ops.md) | 6–8 d | P9 |

Sequential worst case ≈ 15 weeks of single-agent work. P1 grew by a day for the tile build and
P7 shrank by a day, so the total is unchanged. With P3 running alongside the rest of P1 and
P2 — it needs only P1's tile task, sequenced early — and P7 ∥ P8, the critical path is
≈ 11 weeks.

---

## 4. Milestones

| Milestone | Definition of done | Phases |
| --- | --- | --- |
| **M1 — Routes exist** | `POST /v1/routes/plan` returns a véloroute-preferring route with instructions and infrastructure stats, verified against 10 known corridors | P0–P2 |
| **M2 — Map moves** | Dev-client app renders the cycling map, follows GPS, draws a hardcoded route | P3 |
| **M3 — Plan a ride** | Search → waypoints → alternatives → elevation profile → save, end to end on device | P4 |
| **M4 — Ride it** | Voice turn-by-turn with rerouting completes a real 20 km ride | P5 |
| **M5 — Feature complete** | Recording, GPX, offline, accounts all shipped behind no flags | P6–P8 |
| **M6 — Store ready** | Green CI, a11y and i18n pass, TestFlight + Play internal track builds live, trial server running with a tested restore | P9–P10 |

Each milestone ends with a **field test**: an actual bicycle, an actual ride, a written
report in `docs/field-tests/`. Simulator testing does not close a navigation milestone.

---

## 5. Risk register

| # | Risk | Impact | Likelihood | Mitigation | Owner phase |
| --- | --- | --- | --- | --- | --- |
| R1 | Routing quality is subjectively bad — "a local would never ride this" | Fatal to the product thesis | High | Build the golden-corridor evaluation harness in P1 *before* tuning; treat route quality as a test suite, not a vibe | P1 |
| R2 | OSM cycling data is patchy outside NW Europe | Poor routes in some regions | High | Ship v1 with an explicit supported-region list; degrade preference weight where `bike_network` coverage is thin; surface data quality in-app | P1, P10 |
| R3 | Public tile/geocoding endpoints throttle or block us | Broken app in production | Low (designed out for tiles) | Tiles are self-hosted from the first build in every environment, so there is no public tile dependency to lose. Geocoding is proxied and cached by the API, with Photon self-hosted before public launch | P1, P2, P10 |
| R4 | Background location gets the app rejected or killed by the OS | No navigation | Medium | Justify background location in store metadata from day one; use foreground service on Android and `UIBackgroundModes: location` on iOS; test on real devices with battery optimisation on | P5, P10 |
| R5 | GraphHopper memory drives the whole hosting bill | Infra cost blowout | Low (staged) | Landmarks-only instead of CH; region scope as the memory dial; trial runs one country on one ~€26/mo server. Cloud spend is a triggered decision, not a default — see [DEPLOYMENT.md](DEPLOYMENT.md) | P1, P10 |
| R6 | Expo/MapLibre native module churn on SDK upgrades | Build breakage | Medium | Pin exact versions; `expo-doctor` in CI; upgrade only between milestones | P0, P3 |
| R7 | Offline routing is far harder than offline tiles | Scope creep in P7 | Medium | P7 ships offline **tiles + cached route** only; offline *routing* is explicitly v1.1 | P7 |
| R9 | P1's tile build slips and blocks P3's map work | Critical path delay | Medium | Sequence the tile task early within P1, before model tuning; a plain vector basemap archive unblocks P3 if the cycling schema lands late | P1 |
| R8 | ODbL/attribution non-compliance | Legal + store risk | Low | Attribution requirements are a P10 checklist item with a blocking acceptance criterion | P10 |

---

## 6. Working agreements for agents

1. **The contract docs are authoritative.** If an implementation needs to diverge from
   [API-CONTRACT.md](API-CONTRACT.md), change that document in the same PR and say so.
2. **One phase, one branch, one PR.** Do not begin a downstream phase inside an upstream
   phase's PR.
3. **Every phase ends green.** Lint, typecheck and tests pass in CI before the phase is
   called done. A phase that leaves CI red is not done.
4. **No secret in the mobile bundle.** Anything that needs a key goes through the API.
5. **Write the test that proves the acceptance criterion.** Each plan's acceptance
   criteria are written to be mechanically checkable; make them so.
6. **Record surprises.** If reality contradicts a plan, append a `## Deviations` section
   to that plan file rather than silently doing something else.
