# ADR 0003 — Self-hosted GraphHopper as the routing engine

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 1, 2, 10

## Context

The product *is* the routing preference. We need an engine where "prefer signed
véloroutes, then cycle tracks, then bike lanes, then quiet streets" is expressible,
tunable without a recompile, and testable.

Candidates: GraphHopper, Valhalla, OpenRouteService (hosted or self-hosted), BRouter,
OSRM.

## Decision

Self-host **GraphHopper** (open source, Apache 2.0) with per-region OSM extracts, SRTM
elevation, and five cycling profiles defined as JSON **custom models**.

## Rationale

1. GraphHopper exposes `bike_network` — derived from OSM `route=bicycle` relation
   membership, valued `INTERNATIONAL`/`NATIONAL`/`REGIONAL`/`LOCAL`/`MISSING` — as a
   first-class encoded value usable directly in a custom model. That is *exactly* the
   véloroute preference, available as data rather than as a hand-rolled heuristic. No
   other engine offers it as cleanly.
2. Custom models are JSON. Tuning is a config change and a test run, not a Java build.
3. `details=` returns per-edge encoded values as intervals over the geometry, which is
   how we compute the infrastructure statistics the app displays.
4. Alternative routes, elevation, GPX-friendly instructions and map matching are all in
   the box.

## Consequences

- We operate a JVM service and an import pipeline. Import is memory-hungry; region sizing
  and RAM measurement are explicit Phase 1 tasks.
- **Priority is clamped to `[0, 1]`.** Custom models must be written as demotions of
  undesirable edges, never as boosts of desirable ones. This is the single most common
  authoring error and is called out in every routing plan.
- Query-time custom models require flexible/LM mode; CH speed-ups only apply to fixed
  precompiled profiles. We precompile the five presets with CH and use LM for the e-bike
  and avoid-steep modifiers.
- Adding a country is a config entry plus an import run.

## Alternatives rejected

- **Valhalla.** Excellent dynamic costing and tiled routing, but bicycle costing exposes
  `use_roads`/`use_hills`/`bicycle_type` rather than route-network membership; preferring
  signed véloroutes would mean patching the costing model in C++.
- **GraphHopper's own hosted Directions API.** Evaluated seriously in 2026-08 and rejected on
  cost, counter-intuitively: custom models — our entire product thesis — are gated to the
  Premium plan at €384/mo, more than the whole cloud deployment design and roughly 15× the
  trial server. Hosted custom profiles are additionally restricted to a plan-dependent bounding
  box, which our seven-country coverage may exceed. And it would not remove the OSM extract
  pipeline anyway, since the vector tiles and the named-route index both need the extracts
  regardless — so the operational saving is one container, not one pipeline. Revisit only if
  self-hosting proves operationally painful; `RoutingProvider` (Phase 2) keeps the door open.
- **OpenRouteService (hosted).** Good cycling profiles, but rate-limited, not tunable to
  our preference, and it would put a third-party dependency on the critical path.
- **BRouter.** Its profile language is expressive and cycling-savvy, and it is genuinely
  strong here — but the operational tooling, alternatives support and instruction quality
  are weaker, and it is a smaller ecosystem to hire and debug against. Worth revisiting if
  GraphHopper's route quality disappoints in Phase 1 evaluation.
- **OSRM.** Fastest engine available, but the profile is compiled into the graph; every
  preference change means a full re-extract. Wrong shape entirely for tunable routing.
