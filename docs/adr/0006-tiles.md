# ADR 0006 — Self-hosted PMTiles vector tiles, from the first line of code

**Status:** Accepted · **Date:** 2026-08 · **Supersedes:** the dev-raster variant of this ADR
· **Phases:** 1, 3, 7, 10

## Context

The map must visually emphasise what the router optimises for: cycleways, signed network
corridors, surface quality. It also has to be downloadable for offline use, and it has to be
legal at app scale.

CyclOSM serves exactly the right cartography — but as **raster** tiles from the OSM France
infrastructure under the OSMF fair-use tile policy, which app-scale traffic would breach. It
is therefore only ever a development convenience, never a production option.

The question this ADR settles is whether that development convenience is worth taking at
all, or whether we build our own tiles from day one.

## Decision

**Build our own vector tiles from the start. Do not use CyclOSM at any stage.**

Tiles are built with **Planetiler** from the same Geofabrik extracts as the routing graph, in
the same pipeline run, published as a **PMTiles** archive per region, and rendered with our
own MapLibre styles (`velo-carte-day` / `velo-carte-night`).

The first build happens in **Phase 1**, alongside the routing graph, against the same small
development extract. Phase 3 therefore develops against real vector tiles from its first day.
Phase 7 owns *offline* — region catalogue, download manager, route caching, CDN publishing —
and no longer owns the tile pipeline.

## Rationale for rejecting a raster development stage

1. **Raster and vector are different rendering paths.** Developing against raster teaches
   nothing about vector tile performance, memory, style expression, or layer interaction.
   Every question Phase 3 needs to answer about the map would be answered against a stack
   that production does not use.
2. **The styles could not be validated when written.** Phase 3 authors the cycling
   cartography — network casings, surface dashes, POI layers. Against raster tiles those
   styles are unrenderable, so authoring and validation would be separated by four phases.
   Cartography problems would surface in Phase 7, long after the styles were written.
3. **The switchover is pure throwaway work**: a `USE_VECTOR_TILES` flag, a second style path,
   and a re-validation pass, all deleted immediately after use.
4. **The cost of building early is small.** Phase 1 already downloads and manages the
   extracts. Planetiler on a single small extract is well under an hour, and PMTiles in
   development needs only a static file server supporting HTTP range requests — no tile
   server process, no CDN, no cloud account.
5. **One pipeline enforces map/router agreement structurally.** Building tiles and the
   routing graph from the same extract in the same run makes it impossible for the map to
   show a path the router refuses to use. That divergence is maddening mid-ride, and
   preventing it by construction is worth more than preventing it by convention.

## Consequences

- Vector tiles give runtime styling: the same tiles render the day style, the night style,
  and the route-infrastructure overlay without new downloads.
- PMTiles is a single addressable archive served by HTTP range requests, so production
  hosting is object storage plus a CDN with no server process.
- We own the cartography: cycle network shields, surface dashes and gradient shading are ours
  to design rather than inherited from a general-purpose basemap.
- Phase 1 grows a tile-build task and its schema definition, and its estimate grows by
  roughly a day. Phase 7 shrinks by about as much and becomes coherently about offline.
- Phase 3 cannot start its map work until Phase 1 has produced a development PMTiles archive.
  Phase 1 already precedes Phase 3, and the tile build is early within it, so this does not
  extend the critical path — but it is a real ordering constraint, and Phase 3's entry
  criteria state it.
- Cost: a weekly Planetiler run (CPU-heavy, ~1 h per country on a modest machine) and object
  storage per region.
- **Serving moves with the hosting stage** and costs almost nothing to change, because PMTiles
  is just files over HTTP range requests: Caddy on the trial box behind Cloudflare's free tier,
  then S3 + CloudFront, then Cloudflare R2 once egress passes ~$200/mo (R2 charges $0 egress).
  The app follows without a release because the style is served from the API, not bundled — see
  [0008-staged-hosting.md](0008-staged-hosting.md) and [../DEPLOYMENT.md](../DEPLOYMENT.md).
- **No CyclOSM or OSM public tile endpoint appears anywhere in this project**, in any
  environment. There is no dev-only exception to police, which is the cleanest possible
  version of this constraint.

## Alternatives rejected

- **CyclOSM raster for development, PMTiles for production** (the previous decision).
  Rejected for the five reasons above: it defers cartography validation, teaches the wrong
  performance lessons, and creates throwaway switchover work to save a build step that Phase
  1 is almost already doing.
- **CyclOSM public tiles in production.** Breaches the OSMF fair-use policy; we would be
  blocked without notice, and rightly.
- **MapTiler / Mapbox hosted tiles.** Fine cartography, but a key in the app, usage billing,
  and less freedom to style cycling infrastructure the way this app needs.
- **Raster tiles we host ourselves.** Simpler to build, but no runtime styling, no night mode
  without a second pyramid, and far larger offline downloads.
