# Phase 3 — Mobile app shell & map

**Estimate:** 6–8 days · **Depends on:** Phase 0, plus Phase 1's tile build (parallel with the rest of 1, and with 2) · **Branch:** `phase-03-mobile-shell`

## Goal

A dev-client app that renders a cycling-oriented map at 55+ fps, follows the rider's GPS
with a heading-aware puck, and can draw a route line — the canvas every later mobile phase
paints on. No product feature ships here; the map, location, navigation shell and design
system do.

## Entry criteria

- Phase 0 merged; `@velo/shared` and `@velo/geo` importable from the app.
- **Phase 1's tile task complete**: a development `<region>.pmtiles` archive plus the
  published layer contract in `infra/tiles/planetiler/schema.md`, served locally by
  `infra/tiles/serve-dev.sh`. This phase renders real vector tiles from its first day — there
  is no raster development stage, see [../adr/0006-tiles.md](../adr/0006-tiles.md). The rest
  of Phase 1 (model tuning, the eval harness) can proceed in parallel.
- A physical Android device and an iOS device or simulator available. Map performance and
  location behaviour cannot be assessed on a simulator alone.

## Deliverables

```
apps/mobile/
├── app/                          # expo-router
│   ├── _layout.tsx  (tabs)  index.tsx (Plan)  rides.tsx  settings.tsx
│   └── +not-found.tsx
├── src/
│   ├── features/map/
│   │   ├── MapCanvas.tsx  RouteLine.tsx  LocationPuck.tsx  MapControls.tsx
│   │   ├── camera.ts  styles/velo-carte-day.json  styles/velo-carte-night.json
│   │   └── useMapStyle.ts        # fetch from API, fall back to bundled
│   ├── features/location/
│   │   ├── useCurrentLocation.ts  permissions.ts  locationStore.ts
│   ├── components/ui/            # Button, Sheet, Chip, Text, Icon, Skeleton…
│   ├── theme/                    # tokens, light/dark, typography, useTheme
│   └── lib/                      # api client (from P0), storage, i18n bootstrap
└── app.config.ts  eas.json
```

## Tasks

### 1. Dev client and native configuration

Install `@maplibre/maplibre-react-native` (exact version) with its Expo config plugin,
plus `expo-location`, `expo-keep-awake`, `expo-haptics`, `react-native-mmkv`,
`react-native-gesture-handler`, `react-native-reanimated`,
`react-native-safe-area-context`, `@shopify/react-native-skia` (for the elevation profile
Phase 4 needs).

In `app.config.ts` declare permission strings now, in the rider's words — these are what
the OS shows and what app review reads:

- iOS `NSLocationWhenInUseUsageDescription`: "Vélo Carte uses your location to show where
  you are on the map and to guide you along your route."
- iOS `NSLocationAlwaysAndWhenInUseUsageDescription`: "Vélo Carte keeps following your
  route and recording your ride when your screen is off or you switch apps."
- iOS `UIBackgroundModes: ['location', 'audio']` — `audio` so voice guidance survives
  backgrounding.
- Android: `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`,
  `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`.

Declaring background permissions in this phase is deliberate: it costs nothing now and
avoids a permission-driven native rebuild in the middle of Phase 5.

Build dev clients for both platforms with EAS and document the install in `CLAUDE.md`.

**Done when** dev clients are installed on both platforms and a MapLibre map renders.

### 2. Map canvas

`MapCanvas.tsx` wraps `MapView` with sane cycling defaults: pitch enabled but limited,
rotation enabled, `attributionEnabled` (ODbL — non-negotiable, see
[../DATA-SOURCES.md](../DATA-SOURCES.md) §4), logo disabled, `compassEnabled`.

Expose an imperative handle — `flyTo`, `fitBounds(bbox, padding)`, `setFollowMode` — so
Phases 4 and 5 drive the camera without prop-drilling map state through React.

**Fetch the style from `GET /v1/map/style/:variant`** (Phase 2), keeping the bundled JSON as an
offline fallback for a cold start with no network. The served style carries the tile source URL
from server config, so the tile host can move — the trial box's Caddy, a CDN, object storage —
**without an app release**. Bake the URL into the binary and every host change strands old
installs.

The styles themselves are identical across environments, so what you develop against is what
ships. `useMapStyle.ts` chooses day/night from the colour scheme with
a manual override, and Phase 5 will switch it automatically at dusk.

Verify PMTiles range-request loading works through the MapLibre RN binding early in the phase
— if the local server or the binding mishandles range requests, nothing renders and the
failure looks like a style bug rather than a transport one.

**Done when** the map renders in both styles, gestures are smooth, and `fitBounds` frames a
given bbox correctly with safe-area-aware padding.

### 3. Map style: make cycling infrastructure visible

Author `velo-carte-day.json` / `velo-carte-night.json`. The map must show what the router
optimises for — a rider should be able to *see* why a route went the way it did:

- Signed networks (`icn`/`ncn`/`rcn`) as distinct coloured casings, weight by tier.
- `highway=cycleway` and designated paths in a strong, consistent green.
- Unpaved surfaces as a dashed overlay — a rider on 25 mm tyres needs this.
- Cycle-relevant POIs from z14: repair stations, drinking water, bike shops, train stations.
- Night style tuned for a bar-mounted phone at dusk: high contrast, low overall luminance,
  no large bright fills.

Author these against Phase 1's published schema and validate them **as you write them**
against the real development archive. This is the reason the tile build moved into Phase 1:
cartography written blind and validated four phases later is cartography that gets rewritten.

If the styles need a tile attribute the schema does not carry, that is a schema change in
`infra/tiles/planetiler/` — raise it and update `schema.md` and the styles in one PR, rather
than working around it in the style.

**Done when** both styles are committed, validated by a style linter in CI, and render every
cycling layer correctly against the development PMTiles archive on a device.

### 4. Location

`permissions.ts` implements a staged request: explain in-app *before* the OS prompt (a
denied prompt is nearly unrecoverable), request when-in-use first, and defer background
permission until Phase 5 actually needs it. Handle "denied", "restricted" and
"reduced accuracy" (iOS 14+) with distinct, actionable UI — reduced accuracy makes
navigation useless and the rider needs to be told so plainly.

`useCurrentLocation.ts` subscribes with `Accuracy.BestForNavigation`, exposes
`{ location, heading, accuracyM, status }`, and throttles React updates to 1 Hz while
keeping the raw stream available at full rate for Phase 5's snapping.

`LocationPuck.tsx`: position dot, heading cone, and an accuracy circle that is honest —
riders under tree cover deserve to see when the fix is poor rather than a confident dot in
the wrong place.

**Done when** the puck follows a real walk outdoors on both platforms, heading rotates
correctly, and every permission state has tested UI.

### 5. Camera modes

`camera.ts` implements `free`, `follow` (centred, north-up), `followWithHeading` (centred,
rotated, pitched — the navigation mode) and `overview` (fit route bbox). Transitions are
animated and interruptible; any user gesture drops to `free` and shows a "recentre" button.

This interaction is the single most-used control in the app. Get the feel right here and
Phase 5 inherits it.

**Done when** all four modes work, gesture interruption is immediate, and recentring
restores the prior mode.

### 6. Route rendering

`RouteLine.tsx` draws a `Route` geometry: a casing plus a main line, a distinct style for
unselected alternatives, and — the differentiating detail — **infrastructure-aware
colouring**, where segments on signed networks or cycleways render in the infrastructure
colour and shared-road segments render muted. This turns `RouteStats` from a number into
something visible on the map.

Include start/end/waypoint markers and a `fitToRoute` helper.

Render from a hardcoded fixture in this phase; Phase 4 supplies real data.

**Done when** a fixture route renders with correct colouring at 55+ fps while panning on a
Pixel 6a, measured with the RN performance monitor.

### 7. Design system

`src/theme/` with tokens for colour, spacing (4 pt grid), radii, elevation and a type
scale. Two considerations dominate every choice:

- **Outdoor legibility.** Minimum body text 16 pt, minimum touch target 48×48 dp, contrast
  ≥ 4.5:1 in day mode and ≥ 7:1 for navigation text. Assume bright sun and a moving bike.
- **Glanceable navigation.** The Phase 5 maneuver banner needs a display type size that
  reads at arm's length in under half a second.

Build primitives: `Text`, `Button` (with a `size="glove"` variant for large targets),
`BottomSheet` (a wrapper over `@gorhom/bottom-sheet` with snap points the whole app shares),
`Chip`, `Card`, `Skeleton`, `EmptyState`, `ErrorState`. Every one supports dark mode and
Dynamic Type.

**Done when** a Storybook-style gallery screen (dev-only route) shows every component in
both themes at three Dynamic Type sizes.

### 8. App shell

expo-router tabs: **Plan** (map, full-bleed), **Rides**, **Settings**. Configure a root
error boundary, a splash/loading state, deep-link scheme `velocarte://`, and universal-link
association files (they need DNS lead time, so stub them now).

Settings ships real preferences this phase: units, default routing preference, map style
override, language. Persist to MMKV; Phase 8 syncs them to the server.

**Done when** navigation works, state survives a reload, and the app restores its last tab.

### 9. API integration proof

Point the Phase 0 client at the Phase 2 API (or a local mock if Phase 2 is still in
flight), and wire `GET /v1/health` into a dev-only diagnostics screen showing API
reachability, routing status and app/build version. This is the screen that answers "is it
the app or the server?" for the rest of the project's life.

**Done when** the diagnostics screen reports live API status and handles the offline case.

### 10. Localisation

Every string this phase introduces goes through `t()` in all three locales (`en`, `fr`,
`de`) using the Phase 0 infrastructure. Add the Settings language picker, and use logical
layout properties (`start`/`end`) in every primitive so later RTL support costs nothing.

**Done when** no hardcoded user-facing string exists, the key-parity test passes, and the
language picker switches the UI live without a restart.

## Interfaces published by this phase

- `<MapCanvas />` + imperative `MapHandle` (`flyTo`, `fitBounds`, `setFollowMode`).
- `<RouteLine route={Route} variant />` consuming `@velo/shared` `Route` directly.
- `useCurrentLocation()` and the location permission flow.
- The theme and UI primitives.
- Camera mode machine.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | Camera state machine, permission state reducer, style selection | Jest |
| Component | UI primitives in both themes, all states | React Native Testing Library |
| Device | Map fps while panning; puck tracking on a real outdoor walk | Manual, recorded in PR with numbers |
| Static | `expo-doctor`, map style lint | CI |

## Acceptance criteria

- [ ] Dev clients build and install on both platforms via EAS.
- [ ] Map renders our own vector tiles in day and night styles; style switches with the system theme.
- [ ] The style is fetched from the API and falls back to the bundled copy offline; changing the
      configured tile URL server-side moves the map source with no app rebuild.
- [ ] Location puck tracks a real outdoor walk on both platforms with correct heading.
- [ ] All four camera modes work; a gesture interrupts follow immediately.
- [ ] Every cycling layer in the Phase 1 schema renders correctly on a device.
- [ ] A fixture route renders with infrastructure-aware colouring.
- [ ] Sustained ≥ 55 fps panning at z14 on a Pixel 6a-class device, measured and recorded.
- [ ] OSM attribution is visible on every screen showing the map.
- [ ] Every location permission state has a tested, actionable UI path.
- [ ] Settings persist across restarts.
- [ ] The component gallery renders every primitive in both themes and 3 type sizes.

## Risks

| Risk | Mitigation |
| --- | --- |
| MapLibre RN + Expo config plugin friction on New Architecture | Prove the dev client build on both platforms in task 1, before any other work; if it fails, raise immediately — it blocks the phase |
| PMTiles range requests fail through the RN binding or the dev server | Verify range-request loading in task 2, before any styling work; the failure mode renders an empty map and reads as a style bug |
| Phase 1's tile build slips and blocks this phase | The tile task is sequenced early in Phase 1 specifically to avoid this; if it does slip, a plain vector basemap archive is enough to unblock map and location work while the cycling schema lands |
| Frame drops from re-rendering the map on every location update | Throttle React state to 1 Hz; drive the puck and camera through imperative map APIs, not props |
| iOS reduced-accuracy mode silently degrades navigation | Detect and surface it explicitly with a prompt to enable precise location |

## Exit criteria

Phase 4 can render search results, waypoints and real routes on a working map. Phase 5
inherits camera modes, location streaming and background permissions already declared.
Phase 7 inherits **validated** styles and a proven vector rendering path, and needs only to
publish tiles at scale and make them available offline.
