# ADR 0006 — Self-hosted PMTiles vector tiles for production

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 3, 7, 10

## Context

The map must visually emphasise what the router optimises for: cycleways, signed network
corridors, surface quality. It also has to be downloadable for offline use, and it has to
be legal at app scale.

CyclOSM serves exactly the right cartography — but as raster tiles from the OSM France
infrastructure under the OSMF fair-use tile policy, which app-scale traffic would breach.

## Decision

- **Development:** CyclOSM raster tiles, low volume, dev builds only.
- **Production:** build our own vector tiles with **Planetiler** from the same Geofabrik
  extracts the router uses, publish as a single **PMTiles** archive per region to object
  storage behind a CDN, and render with a custom MapLibre style, `velo-carte-day` /
  `velo-carte-night`.

## Consequences

- Vector tiles give runtime styling: the same tiles render the day style, the night style,
  and the "highlight this route's infrastructure" overlay without new downloads.
- PMTiles is a single addressable archive served by HTTP range requests — no tile server
  process, just object storage and a CDN. Operationally this is close to free.
- Tiles are rebuilt from the same extract as the routing graph, so the map and the router
  never disagree about whether a path exists. This is worth more than it sounds during
  navigation.
- We own the cartography: cycle network shields, surface dashes and gradient shading are
  ours to design rather than inherited from a general-purpose basemap.
- Cost: a weekly Planetiler run (CPU-heavy, ~1 h per country on a modest machine) and
  object storage per region.
- **Blocking release criterion:** no production build may point at the CyclOSM or OSM
  public tile endpoints. Enforced by a config assertion in Phase 10.

## Alternatives rejected

- **CyclOSM public tiles in production.** Breaches the OSMF fair-use policy; we would be
  blocked without notice, and rightly.
- **MapTiler / Mapbox hosted tiles.** Fine cartography, but a key in the app, usage
  billing, and less freedom to style cycling infrastructure the way this app needs.
- **Raster tiles we host ourselves.** Simpler to build, but no runtime styling, no night
  mode without a second pyramid, and far larger offline downloads.
