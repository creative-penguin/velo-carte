# Phase 5 — Turn-by-turn navigation

**Estimate:** 10–12 days · **Depends on:** Phase 4 · **Branch:** `phase-05-navigation`

## Goal

Ride the route. A navigation session that snaps the rider to the route line, announces
maneuvers by voice at the right distances, detects going off-route and reroutes, survives
backgrounding and screen-off for hours, and ends with an arrival summary.

This is the phase with the most ways to be subtly wrong, and the one where simulator
testing is worth the least. Budget real rides.

## Entry criteria

- Phase 4 merged; a selected `Route` available from `planningStore`.
- Background location permissions declared in Phase 3's `app.config.ts`.
- A bike, a phone mount, and a willingness to ride in the rain.

## Deliverables

```
apps/mobile/src/features/navigation/
├── NavigationScreen.tsx
├── components/  ManeuverBanner.tsx  NextManeuverPreview.tsx  EtaBar.tsx
│                LaneOrPathHint.tsx  OffRouteBanner.tsx  ArrivalSummary.tsx
│                NavigationControls.tsx  TurnListSheet.tsx
├── engine/      navigationMachine.ts   # XState
│               snapping.ts  progress.ts  offRoute.ts  maneuvers.ts
│               voice.ts  rerouting.ts
├── background/  locationTask.ts  notification.ts  keepAlive.ts
└── hooks/       useNavigationSession.ts  useVoiceGuidance.ts
```

## Tasks

### 1. Navigation state machine

`navigationMachine.ts` (XState v5) makes the session explicit rather than a pile of
booleans:

```
idle → starting → navigating ⇄ offRoute
                      ↓            ↓
                   paused      rerouting → navigating
                      ↓
                   arrived → summary
```

State holds: route, snapped position, `distanceAlongM`, current/next maneuver index,
remaining distance and time, off-route strikes, reroute count. Every transition is a named
event, so it is unit testable without a device — and it will be, extensively.

**Done when** the machine has full test coverage over simulated location sequences,
including flapping on/off route and reroute failure.

### 2. Snapping and progress

`snapping.ts` projects each raw GPS fix onto the route polyline using `nearestPointOnLine`
from `@velo/geo`, constrained to a forward window around the last known position — an
unconstrained nearest-point search snaps to the wrong leg the moment a route crosses itself,
which happens constantly on loop rides and switchbacks.

Rules that separate a good implementation from a frustrating one:
- Reject fixes with `accuracy > 50 m` for snapping, but still use them for the raw track.
- Never move `distanceAlongM` backwards by more than 20 m — GPS noise stalls otherwise.
- Cap forward jumps at plausible cycling speed × elapsed time; a 200 m jump in one second is
  a bad fix, not a sprint.
- Under a bridge or in an urban canyon, hold the last good snap and interpolate by heading
  and speed for up to 10 s before declaring uncertainty.

`progress.ts` derives remaining distance/time from `distanceAlongM`, recomputing ETA from
the rider's own rolling average speed over the last 5 minutes rather than the routing
engine's estimate — riders differ from the model by 30% in both directions, and an ETA that
never adapts is worse than none.

**Done when** replaying recorded GPS traces (committed as fixtures) produces monotonic,
plausible progress, including a self-crossing loop route and a tunnel gap.

### 3. Maneuvers

`maneuvers.ts` converts `Instruction[]` into a display and announcement schedule. Each
maneuver announces up to three times, at distances scaled to current speed:

| Trigger | Distance (at ~18 km/h) | Text |
| --- | --- | --- |
| Early | 400 m | "In 400 metres, turn right onto Quai de la Fosse" |
| Approach | 150 m | "In 150 metres, turn right" |
| Immediate | 30 m | "Turn right" |

Scale by speed (a fast descent needs earlier warning), suppress the early announcement when
maneuvers are closer than 400 m apart, and chain consecutive close turns into one
announcement ("Turn right, then immediately left"). Announce dismount instructions
explicitly — `Instruction.dismount` means steps or a pedestrian zone, and a rider needs
warning before arriving at a staircase at speed.

`ManeuverBanner` shows the icon, the distance counting down, and the street name, at a size
readable at arm's length in sunlight. `NextManeuverPreview` shows what follows.

**Done when** announcement scheduling is unit tested across speeds and maneuver spacings,
and no maneuver is announced twice or skipped in trace replay.

### 4. Voice guidance

`voice.ts` over `expo-speech`, with an audio session configured to **duck** other audio
rather than stop it — riders listen to music and podcasts, and a navigation app that kills
playback gets deleted.

- iOS: `playsInSilentModeIOS: true` and `interruptionModeIOS: DuckOthers`, so guidance is
  audible even with the ringer switch off (a rider will not notice the switch).
- Android: audio focus `AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`.
- Route audio to Bluetooth when connected.
- A queue that drops stale announcements — an "in 400 metres" that arrives after the turn is
  worse than silence.
- Voice toggle in navigation controls; volume follows the media stream.

**Done when** guidance ducks Spotify on both platforms, plays over Bluetooth, works with the
iOS silent switch on, and stale announcements are dropped.

### 5. Off-route detection and rerouting

`offRoute.ts`: off-route when the perpendicular distance to the route exceeds
`max(40 m, 3 × accuracy)` for **3 consecutive** good fixes — a single-fix trigger produces
false positives every time a rider passes a tall building.

Distinguish two cases, because they need different responses:
- **Deviation** — the rider took a different road. Reroute from the current position to the
  remaining waypoints.
- **Wrong direction on the route** — the rider is on the line but heading backwards.
  Prompt "make a U-turn", do not reroute.

`rerouting.ts` calls `/v1/routes/plan` from the snapped position with the remaining
waypoints and the same options, with a 10 s timeout, exponential backoff, and a maximum of
one automatic reroute per 30 s. If rerouting fails (no network), keep navigating the
original route, show a persistent banner, and retry when connectivity returns — never drop
the rider into a blank screen.

Announce "rerouting" once, and announce the new first maneuver when it arrives.

**Done when** trace replay with a deliberate wrong turn reroutes within 5 s, false positives
are zero across all fixture traces, U-turn detection works, and offline reroute failure
degrades as described.

### 6. Background operation

The hardest platform work in the project.

- `expo-location`'s `startLocationUpdatesAsync` with a background task
  (`locationTask.ts`), `Accuracy.BestForNavigation`, `pausesUpdatesAutomatically: false`
  (iOS pauses aggressively otherwise and loses the ride).
- Android: a **foreground service** with a persistent notification showing the next
  maneuver and remaining distance. Without it, Doze kills the session.
- iOS: `UIBackgroundModes: ['location','audio']` from Phase 3; verify guidance continues
  with the screen locked.
- `expo-keep-awake` while navigating with the screen on; a "dim screen" option for battery.
- Handle interruptions: phone call, low-power mode, OS location-permission revocation
  mid-ride. Each needs a defined recovery.
- Persist session state to MMKV on every update so a process kill resumes rather than loses
  the ride.

**Done when** a 2-hour real ride with the screen off completes with continuous tracking on
both platforms, and force-killing the app mid-ride resumes the session on relaunch.

### 7. Navigation UI

`NavigationScreen`: full-bleed map in `followWithHeading` at high zoom and pitch, maneuver
banner top, ETA bar bottom (arrival time, remaining distance, remaining ascent — cyclists
care about remaining climbing more than remaining minutes), and controls for
mute, overview, end.

Details that matter on a bike:
- Auto night-mode switch at sunset using the route's coordinates.
- Traversed route dimmed behind the rider, upcoming route bright.
- Haptic pulse on maneuver approach — usable when the phone is in a pocket.
- Landscape support for handlebar mounts.
- **One-tap-max** for anything reachable while riding; nothing critical behind a menu.

`TurnListSheet` shows the full instruction list with the current maneuver highlighted.

**Done when** the screen is usable one-handed on a moving bike (assessed on a real ride),
night mode switches automatically, and landscape works.

### 8. Arrival

Detect arrival within 30 m of the destination with speed below 2 m/s for 5 s. Announce it,
show `ArrivalSummary` (distance, time, ascent, average speed, bike-infrastructure share of
what was actually ridden), and offer Save ride (a stub handed to Phase 6), Share, and Done.

Handle intermediate waypoints: announce "stop 1 of 3 reached", then continue.

**Done when** arrival detection fires reliably in trace replay without false positives on a
route passing near its own destination.

### 9. Battery and thermal

Navigation is the app's heaviest workload. Measure and tune:
- Target ≤ 12% battery per hour with the screen on at medium brightness.
- Reduce map re-renders: drive the camera imperatively, never re-render the map per fix.
- Throttle non-essential React updates to 1 Hz while keeping snapping at full rate.
- Detect thermal throttling on iOS and reduce update frequency.

**Done when** a 2-hour ride's battery drain is measured and recorded on both platforms.

### 10. Localisation and voice language

Maneuver and navigation strings in all three locales. Two rules that are easy to get wrong:

- `options.locale` on the routing request drives GraphHopper's instruction language.
- **TTS selects its voice from the instruction language, not the UI language.** A French
  street name read by an English voice is unintelligible, and street names are the part of
  an instruction a rider most needs to recognise. Fall back to the UI locale if no voice is
  installed, then to text-only guidance with a visible notice — never to silence.

Add a Settings option to receive instructions in a language different from the UI, which
touring riders crossing borders often want so spoken names match the signs.

**Done when** guidance works end to end in all three languages and voice selection follows
the instruction language, with the fallback chain tested.

## Interfaces published by this phase

- `useNavigationSession()` — the machine's state and controls.
- The raw location stream with timestamps — Phase 6 records rides from it.
- `snapping.ts`, `progress.ts` — reused by Phase 6 for ride statistics.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | State machine, snapping, announcement scheduling, off-route logic | Jest, trace fixtures |
| Replay | 10+ recorded real GPS traces: urban canyon, tunnel, loop, wrong turn, U-turn, stationary | Custom replay harness |
| Component | Banner, ETA bar, off-route banner in all states | RNTL |
| E2E | Plan → navigate → simulated deviation → reroute → arrive | Maestro + mock location |
| **Field** | ≥ 3 real rides ≥ 20 km, both platforms, one at night, one in rain | Manual, written report |

The replay harness is the workhorse: it makes navigation logic testable in CI without a
device, and every field-test bug should end up as a new committed trace fixture.

## Acceptance criteria

- [ ] Snapping holds correctly on a self-crossing route and through a 10 s signal gap.
- [ ] Progress never moves backwards more than 20 m under GPS noise.
- [ ] Maneuvers announce at three distances, speed-scaled, never twice, never skipped.
- [ ] Voice ducks other audio on both platforms; works with the iOS silent switch on and over Bluetooth.
- [ ] Off-route triggers within 3 fixes; zero false positives across all fixture traces.
- [ ] Reroute completes within 5 s; offline failure degrades to a banner, not a broken screen.
- [ ] A 2-hour screen-off ride tracks continuously on both platforms.
- [ ] Force-killing mid-ride resumes the session on relaunch.
- [ ] Battery drain ≤ 12%/hour screen-on, measured and recorded.
- [ ] Night mode switches automatically at sunset.
- [ ] Three field-test reports committed to `docs/field-tests/`.

## Risks

| Risk | Mitigation |
| --- | --- |
| **iOS kills background location** | `pausesUpdatesAutomatically: false`, correct accuracy class, `audio` background mode; test on a physically locked device, not just backgrounded in a simulator |
| **Android Doze / OEM battery killers** | Foreground service with a location type; test on Xiaomi/Samsung/OnePlus specifically — their aggressive killers are the real-world failure, not stock Android |
| Off-route false positives destroy trust | 3-strike rule with accuracy-scaled threshold; zero false positives across the trace corpus is a hard acceptance criterion |
| Voice guidance annoys or arrives late | Duck don't stop; drop stale announcements; chain close maneuvers; validate in field tests |
| Battery drain makes the app unusable for touring | Measure early in the phase, not at the end; a dim-screen mode; imperative camera updates |
| Snapping bugs only appear in real terrain | Build the replay harness in task 2 and grow the trace corpus from every field test |

## Exit criteria

M4 is reached: a real 20 km ride navigated with voice, at least one reroute, and a correct
arrival summary. Phase 6 records rides from the location stream this phase establishes.
