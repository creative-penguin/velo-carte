# Phase 6 — Ride recording, history & GPX

**Estimate:** 6–8 days · **Depends on:** Phase 5 · **Branch:** `phase-06-rides-and-gpx`

## Goal

Record what was actually ridden — with or without navigation — store it offline-first,
show a history with statistics, and interoperate with the rest of the cycling world through
GPX import and export. Importing a GPX and navigating it is a first-class flow: it is how
touring cyclists already plan.

## Entry criteria

- Phase 5 merged: raw location stream, background task, snapping utilities.
- Phase 2 merged: `/v1/rides*` endpoints with `clientId` idempotency.

## Deliverables

```
apps/mobile/src/features/rides/
├── screens/     RecordScreen.tsx  RideListScreen.tsx  RideDetailScreen.tsx
│                ImportGpxScreen.tsx
├── components/  RecordingControls.tsx  LiveStats.tsx  RideCard.tsx
│                RideStatsPanel.tsx  RideMap.tsx  SplitsTable.tsx
├── engine/      recorder.ts  rideStats.ts  autoPause.ts  trackSmoothing.ts
├── storage/     rideRepository.ts  schema.sql  syncQueue.ts
└── gpx/         gpxWriter.ts  gpxParser.ts  gpxImport.ts
packages/geo/src/gpx.ts        # shared parser/writer used by app and API
```

## Tasks

### 1. Local ride storage

`expo-sqlite` with WAL mode. Tracks are append-heavy and can reach 20 000 points on a long
tour, so points live in their own table and are appended in batches:

```sql
CREATE TABLE rides (
  id TEXT PRIMARY KEY,            -- client UUID, becomes clientId on the server
  server_id TEXT, name TEXT,
  started_at INTEGER, ended_at INTEGER,
  distance_m REAL, moving_duration_s INTEGER, total_duration_s INTEGER,
  ascent_m REAL, descent_m REAL, avg_speed_mps REAL, max_speed_mps REAL,
  bike_infra_ratio REAL, route_id TEXT,
  state TEXT,                     -- recording | paused | finished
  sync_state TEXT,                -- local | pending | synced | conflict
  created_at INTEGER
);
CREATE TABLE ride_points (
  ride_id TEXT, seq INTEGER, lon REAL, lat REAL, ele REAL,
  ts INTEGER, accuracy REAL, speed REAL,
  PRIMARY KEY (ride_id, seq)
);
CREATE INDEX idx_rides_started ON rides(started_at DESC);
```

Write points every 5 seconds in a transaction rather than per fix; per-fix writes cause
visible jank and burn battery over a four-hour ride.

**Done when** a simulated 4-hour, 15 000-point ride writes and reads back correctly, and
insert time stays flat as the track grows.

### 2. Recorder

`recorder.ts` consumes the Phase 5 location stream and appends points, independent of
whether navigation is active — riders record unplanned rides constantly.

- Filter points with `accuracy > 30 m` from statistics, but keep them in the raw track.
- `trackSmoothing.ts` applies a light Kalman-style filter for display and distance; raw
  points are preserved for export, because a GPX consumer expects what the device saw.
- `autoPause.ts` pauses below 0.8 m/s for 10 s and resumes above 1.5 m/s, distinguishing
  `movingDurationS` from `totalDurationS`. A traffic-light stop must not drag the average
  speed down — that is the statistic riders check first and complain about loudest.
- Crash safety: state and the last sequence number are persisted continuously, so a killed
  app resumes an in-progress recording on relaunch.

**Done when** replaying fixture traces yields distance within 2% of a reference tool,
auto-pause is tested at traffic-light and café-stop timescales, and a mid-ride kill resumes.

### 3. Recording UI

`RecordScreen` with a large start/pause/stop control (glove-sized, per Phase 3's `size="glove"`),
live stats — distance, time, current and average speed, ascent — and the track drawn behind
the rider. Recording can run alongside navigation; when it does, the navigation UI owns the
screen and recording shows as a small indicator.

Stopping asks to save or discard, with a name defaulted from the start/end locality and
time of day ("Morning ride from Nantes").

**Done when** recording works standalone and alongside navigation, and controls are usable
one-handed on a moving bike.

### 4. Ride statistics

`rideStats.ts` computes: distance, moving and total time, average and max speed, ascent and
descent (with the same noise threshold as `@velo/geo`, otherwise a flat ride reports 200 m
of climbing), per-kilometre splits, and — the app's signature — the **bike-infrastructure
share of what was actually ridden**, obtained by posting the track to `/v1/routes/match` and
reading the returned stats.

That last one closes the loop: the app promised infrastructure when planning, and it reports
what the rider actually got.

Elevation from GPS is noisy; prefer the matched route's SRTM elevation when
`matchedRatio > 0.8`, and fall back to smoothed barometric/GPS elevation otherwise.

**Done when** statistics match a reference tool within 2% on distance and 10% on ascent for
fixture traces, and infrastructure share is populated after matching.

### 5. History and detail

`RideListScreen`: reverse-chronological cards with a map thumbnail (from the simplified
preview geometry), date, distance, duration, ascent. Grouped by month, infinite scroll,
pull to refresh, search by name, filter by date range and distance.

`RideDetailScreen`: full-screen map with the track, `RideStatsPanel`, the Phase 4
`ElevationProfile` and `InfrastructureBreakdown` components reused directly, a splits
table, and actions (rename, export GPX, delete, "ride again" — which loads the ride's
endpoints into `planningStore`).

Rendering a 20 000-point track will drop frames if drawn raw: simplify for display with the
Phase 0 Douglas–Peucker implementation at zoom-appropriate tolerance.

**Done when** a list of 100 rides scrolls at 60 fps and a 20 000-point ride detail renders
without frame drops.

### 6. GPX export

`packages/geo/src/gpx.ts` — one writer shared by the app and the API, so a GPX exported from
either is byte-identical in structure. GPX 1.1 with `<trk>`, `<trkseg>`, `<trkpt>` carrying
`<ele>` and `<time>`, plus metadata: name, description, our creator string, and the ODbL
attribution required by [../DATA-SOURCES.md](../DATA-SOURCES.md) §4.

Saved routes export as `<rte>` with waypoints **and** a `<trk>` of the geometry — some
devices read only one or the other, and shipping both avoids a class of support tickets.

Export goes through `expo-sharing` to the OS share sheet.

**Done when** output validates against the GPX 1.1 XSD, and files import successfully into
at least two third-party tools (verified manually and recorded in the PR).

### 7. GPX import

`gpxParser.ts` parses GPX 1.0 and 1.1, tracks and routes, handling multiple segments,
missing elevation and missing timestamps. Import from the OS file picker or a shared file
(register the `application/gpx+xml` document type in `app.config.ts`).

Two destinations for an imported file:
- **As a route to navigate** — post to `/v1/routes/match` to snap it to the network and
  produce instructions, which is what makes a downloaded touring GPX navigable. Warn when
  `matchedRatio < 0.8` and offer to follow the raw line without turn instructions.
- **As a past ride** — store it in history with computed statistics.

Guard against hostile and malformed input: cap at 100 000 points, stream the parse rather
than loading the DOM, reject XXE explicitly (external entity expansion in an XML parser is
the classic vulnerability here), and show a clear error rather than a crash.

**Done when** a corpus of real GPX files from Komoot, Strava, Garmin, RideWithGPS and
OpenStreetMap-derived tools all import correctly, and malformed/hostile files fail safely.

### 8. Sync

`syncQueue.ts` uploads finished rides to `/v1/rides` when authenticated and online,
idempotently on `clientId`, with exponential backoff. Sync runs on app foreground, on
network recovery, and after a ride is saved. Unauthenticated rides stay local and upload
when the user signs in (Phase 8).

Conflict policy: the server wins on metadata (name, notes edited elsewhere), the client
wins on track data (the device recorded it). Rides deleted on the server are removed
locally on next sync.

**Done when** a flaky-network test uploads exactly once, offline rides queue and drain on
reconnect, and sign-in uploads the local backlog.

### 9. Localisation

Ride, statistics and GPX strings in all three locales; locale-aware date, duration and split
formatting; ride names generated from locality and time of day ("Morning ride from Nantes")
localised properly rather than by string concatenation.

**Done when** the rides flow is fully usable in all three locales.

## Interfaces published by this phase

- `rideRepository` — local ride CRUD, reused by Phase 8 for sign-in backlog upload.
- `packages/geo/src/gpx.ts` — shared parser/writer.
- `rideStats.ts` — reused by Phase 5's arrival summary, replacing its stub.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | Stats, auto-pause, smoothing, GPX parse/write round-trip | Jest |
| Corpus | 20+ real GPX files from 5+ tools; malformed and hostile inputs | Fixture suite |
| Integration | SQLite repository, sync queue under flaky network | Jest + mocked transport |
| Performance | 15 000-point ride: write, read, render | Benchmark, recorded |
| E2E | Record → stop → save → view → export | Maestro |
| Field | A real recorded ride matches a reference computer within 2% | Manual report |

## Acceptance criteria

- [ ] A 4-hour, 15 000-point recording completes without data loss or jank.
- [ ] Distance within 2% and ascent within 10% of a reference tool on fixture traces.
- [ ] Auto-pause distinguishes moving from total time correctly.
- [ ] A mid-ride app kill resumes the recording on relaunch.
- [ ] GPX export validates against GPX 1.1 and imports into two third-party tools.
- [ ] The GPX corpus (5+ source tools) imports correctly; hostile input fails safely with no XXE.
- [ ] An imported GPX can be navigated via map matching.
- [ ] Sync is idempotent under a double-submit and flaky-network test.
- [ ] Ride list scrolls at 60 fps with 100 rides; detail renders a 20 000-point track cleanly.
- [ ] Infrastructure share is computed for recorded rides.

## Risks

| Risk | Mitigation |
| --- | --- |
| GPS-derived ascent is wildly inaccurate | Prefer matched-route SRTM elevation; apply a noise threshold; state the method in the UI |
| Long-ride SQLite performance degrades | Batch inserts every 5 s; benchmark at 15 000 points in this phase, not later |
| GPX dialects in the wild vary enormously | Build the corpus test suite first; treat every real-world failure as a new fixture |
| Malicious GPX (XXE, billion laughs) | Streaming parser with entity expansion disabled; point cap; explicit security test |
| Sync duplicates rides | Server-side `UNIQUE (user_id, client_id)` from Phase 2 plus a client double-submit test |

## Exit criteria

Rides are recorded, stored, viewable, exportable and importable. Phase 8 wires them to a
real account and drains the local backlog on sign-in.
