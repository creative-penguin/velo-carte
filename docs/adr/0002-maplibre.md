# ADR 0002 — MapLibre React Native for map rendering

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 3, 5, 7

## Context

We need a vector map with runtime styling (to highlight cycle infrastructure), a
smooth camera for turn-by-turn, offline region downloads, and no per-map-load billing or
mandatory vendor token.

## Decision

Use `@maplibre/maplibre-react-native` (v11.x), the community MapLibre Native binding,
installed through its Expo config plugin.

## Consequences

- No access token and no vendor pricing tier; tile hosting cost is ours and is
  predictable (see ADR 0006).
- Offline is first-class: MapLibre Native's offline pack API downloads a styled region,
  which is what Phase 7 builds on.
- Runtime styling means the cycling emphasis (thick green cycleways, network shields,
  surface dashes) is a style + layer concern, not a data pipeline concern.
- The binding is community-maintained. We pin an exact version, keep map interaction
  behind `src/features/map/` so the dependency surface is small, and treat a MapLibre
  upgrade as its own PR with a device smoke test.
- `react-native-maps` remains available as an emergency fallback for a plain map view,
  but nothing in the app may depend on it.

## Alternatives rejected

- **Mapbox GL RN.** Best-in-class, but requires a token, has usage-based billing, and its
  licence terms are a poor fit for an open-data app.
- **`react-native-maps` (Apple/Google Maps).** No runtime styling of cycle
  infrastructure, no usable offline story, and Google Maps billing on Android.
- **A WebView with MapLibre GL JS.** Fails the 55 fps bar and makes the navigation
  camera and gesture handling painful.
