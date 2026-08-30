# Phase 4 — Search & route planning UX

**Estimate:** 8–10 days · **Depends on:** Phases 2, 3 · **Branch:** `phase-04-route-planning`

## Goal

The app's core loop: search a destination, add and reorder waypoints, choose a riding
preference, compare alternatives with an honest infrastructure breakdown and elevation
profile, and save the result. This is the phase where the product's argument — *we route
you onto véloroutes and we show you the proof* — becomes visible to a user.

## Entry criteria

- Phase 2 merged: `/v1/geocode/*` and `/v1/routes/plan` live and returning real stats.
- Phase 3 merged: map, camera modes, `RouteLine`, theme, UI primitives.

## Deliverables

```
apps/mobile/src/features/planning/
├── screens/       PlanScreen.tsx  SearchScreen.tsx  RouteDetailSheet.tsx
├── components/    SearchBar.tsx  SearchResultList.tsx  WaypointList.tsx
│                  PreferenceSelector.tsx  RouteAlternativeCard.tsx
│                  ElevationProfile.tsx  InfrastructureBreakdown.tsx
│                  RouteOptionsSheet.tsx  SaveRouteDialog.tsx
├── hooks/         useGeocodeSearch.ts  usePlanRoute.ts  useRecentPlaces.ts
├── state/         planningStore.ts     # Zustand: waypoints, options, selection
└── lib/           waypointOrdering.ts  routeFormatting.ts
```

## Tasks

### 1. Planning state

`planningStore.ts` (Zustand + immer) is the single source of truth for a plan in progress:

```ts
interface PlanningState {
  waypoints: Waypoint[];            // index 0 = start, last = destination
  options: RouteOptions;
  routes: Route[]; selectedRouteId: string | null;
  status: 'idle' | 'planning' | 'ready' | 'error'; error: ApiError | null;
  addWaypoint(wp, atIndex?): void; removeWaypoint(i): void;
  moveWaypoint(from, to): void; setStartToCurrentLocation(): void;
  setOptions(patch: Partial<RouteOptions>): void; selectRoute(id): void;
  reverse(): void; clear(): void;
}
```

Persist to MMKV so an interrupted plan survives an app kill — a rider standing at a
junction who gets a phone call should not lose their route.

**Done when** the store is unit tested for every mutation including reordering edge cases,
and rehydration is proven by a test.

### 2. Search

`SearchScreen` with a full-screen search over the map. As-you-type against
`/v1/geocode/search`, debounced 300 ms, biased to the map centre, cancelling in-flight
requests on each keystroke via TanStack Query.

Results show name, a distance-from-you badge, and a `kind` icon. Above them, three
zero-query sections that matter more than search itself for a commuting app: **Current
location**, **Recent places** (last 20, MMKV, deduped by rounded coordinate), and
**Saved routes**.

Also support: paste a coordinate pair (`47.2184, -1.5536` — accept both orders with a
disambiguation hint), and long-press the map to drop a pin, reverse-geocoded to a label.

**Done when** search returns results within 500 ms on a warm cache, cancellation is proven,
and coordinate paste, recents and map-pin selection all work.

### 3. Waypoints

`WaypointList` in a bottom sheet: start, intermediate stops, destination. Drag to reorder
(`react-native-draggable-flatlist`), swipe to delete, tap to edit, and a reverse-direction
button. Adding a stop while a route is displayed inserts it at the **nearest position along
the existing route**, not at the end — `waypointOrdering.ts` computes this by projecting the
new point onto the route with `nearestPointOnLine` from `@velo/geo`. Inserting at the end is
the naive behaviour and it is wrong roughly every time a rider adds a mid-ride café stop.

Enforce the 25-waypoint contract limit with a clear message.

**Done when** reordering re-plans correctly, mid-route insertion picks the right index in a
unit test over several route shapes, and the limit is enforced.

### 4. Preference selector

The most important control in the app. Horizontal chips with icons and one-line
explanations written for riders, not engineers:

| Chip | Sub-label |
| --- | --- |
| **Véloroutes** | Follow signed cycle routes, even if it's longer |
| **Balanced** | Good paths without big detours *(default)* |
| **Fastest** | Get there quickly |
| **Quiet** | Avoid traffic above all |
| **Gravel** | Unpaved paths welcome |

`RouteOptionsSheet` holds the modifiers: e-bike, avoid steep hills, paved only, avoid
ferries. Changing any option re-plans immediately with the previous route kept visible and
dimmed until the new one arrives — a blank map between requests feels broken.

**Done when** each preference produces a visibly different route on a demo corridor, and
option changes re-plan without a blank state.

### 5. Planning and alternatives

`usePlanRoute.ts` wraps `POST /v1/routes/plan` in TanStack Query keyed on waypoints +
options, requesting 3 alternatives. Skeleton state while planning; typed error states for
`no-route-found`, `point-not-routable` (highlight the offending waypoint using
`pointIndex`), `outside-coverage` (name the supported regions) and `routing-unavailable`.

All alternatives draw on the map, the selected one prominent. `RouteAlternativeCard`s in a
horizontal pager show for each: duration, distance, ascent, **bike-infrastructure
percentage**, and a one-line character summary generated from the stats
("Mostly on the EuroVelo 6", "12% on main roads", "Steep in places"). Selecting a card
highlights that route and refits the camera.

**Done when** three alternatives render and are selectable, each error type has distinct
tested UI, and cards show correct stats.

### 6. Elevation profile

`ElevationProfile.tsx` with Skia: elevation against distance, gradient-coloured fill
(green ≤ 3%, amber 3–8%, red > 8%), total ascent/descent, and max gradient. Scrubbing the
profile moves a marker along the route on the map and vice versa — this bidirectional link
is what makes the profile useful rather than decorative.

Downsample to ~300 points for rendering; keep full resolution for statistics.

**Done when** the profile renders a 200 km route at 60 fps while scrubbing, and the map
marker tracks the scrub position accurately.

### 7. Infrastructure breakdown

The proof of the product's claim. `InfrastructureBreakdown.tsx` renders `RouteStats` as:

- A single headline: **"68% on bike infrastructure"** with a segmented bar.
- Named routes traversed: "EuroVelo 6 — 18 km", "V43 — 6 km", with network-tier icons.
- Surface split: paved / gravel / unpaved, with a warning chip when unpaved exceeds 20% and
  the profile is not `gravel`.
- Road-class exposure: kilometres on main roads, called out when non-trivial.

Tapping any category highlights those segments on the map. That interaction is what turns a
statistic into something a rider trusts.

**Done when** the breakdown matches API values exactly, and category highlighting selects
the correct map segments.

### 8. Route detail and saving

`RouteDetailSheet` — a three-snap-point bottom sheet (peek: summary; half: alternatives +
breakdown; full: turn list + elevation + actions). Actions: **Start navigation** (a stub
handing off to Phase 5), **Save**, **Share GPX**, **Reverse**, **Add stop**.

`SaveRouteDialog` posts to `/v1/saved-routes` with a name defaulted from endpoints
("Nantes → Angers"). While unauthenticated (pre-Phase 8), save locally and queue for sync,
so the feature is usable before accounts exist.

**Done when** sheet snapping is smooth, saving works both locally and against the API, and
GPX sharing opens the OS share sheet with a valid file.

### 9. Offline and error resilience

Show a persistent banner when offline. Cache the last successful plan per waypoint set in
TanStack Query's persisted cache so a previously planned route is viewable without network.
Planning while offline shows an explicit "you're offline" state, never a spinner that never
resolves.

**Done when** airplane-mode testing shows cached routes viewable, and every failure mode
reaches a terminal state with a retry affordance.

### 10. Localisation

All planning strings in `en`, `fr`, `de`. The five routing-preference names and sub-labels
are the app's core proposition and get a **native-speaker review** rather than a machine
translation — Phase 9 verifies this, but the strings are written here. Distances, durations
and elevations use the Phase 0 formatters with locale and units as independent axes.

**Done when** the planning flow is fully usable in all three locales and preference names
read naturally to a native cyclist.

## Interfaces published by this phase

- `planningStore` — read by Phase 5 to start navigation from the selected route.
- `<ElevationProfile />` and `<InfrastructureBreakdown />` — reused by Phase 6 for rides.
- `useRecentPlaces` — reused by Phase 5's destination change flow.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | Store mutations, waypoint insertion ordering, formatting, stat aggregation | Jest |
| Component | Search, cards, breakdown, profile in all states | RNTL |
| Integration | Plan flow against a mocked API covering every error type | MSW |
| E2E | Search → waypoint → preference → alternative → save | Maestro |
| Device | Profile scrub fps; map fps with 3 alternatives drawn | Manual, recorded |

## Acceptance criteria

- [ ] Search returns results in ≤ 500 ms warm; recents, current location and coordinate paste all work.
- [ ] Waypoints can be added, reordered, deleted; mid-route insertion picks the nearest index.
- [ ] All five preferences produce visibly different routes on a demo corridor.
- [ ] Three alternatives render, are selectable, and show correct stats.
- [ ] The infrastructure breakdown matches API values exactly; tapping a category highlights the map.
- [ ] Elevation profile scrubs at 60 fps on a 200 km route with a linked map marker.
- [ ] Saving works authenticated and unauthenticated (queued).
- [ ] Every API error type has distinct, actionable UI — no raw server strings.
- [ ] A previously planned route is viewable offline.
- [ ] Maestro E2E covers the full happy path.

## Risks

| Risk | Mitigation |
| --- | --- |
| Re-planning on every option change feels laggy | Keep the previous route visible and dimmed; debounce 250 ms; rely on the API's 10-min cache |
| Elevation profile jank on long routes | Downsample for rendering; Skia, not SVG; measure on a Pixel 6a with a 200 km route |
| Users don't understand the preference chips | Sub-labels in rider language; a first-run explainer; revisit after M3 field testing |
| Bottom sheet + map gesture conflicts | Use `@gorhom/bottom-sheet` with gesture-handler config proven in Phase 3; test on both platforms |

## Exit criteria

M3 is reached: a rider can plan a real route end to end on a device. Phase 5 takes the
selected route from `planningStore` and navigates it.
