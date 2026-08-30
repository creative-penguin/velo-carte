# Phase 10 — Release & operations

**Estimate:** 6–8 days · **Depends on:** Phase 9 · **Branch:** `phase-10-release-ops`

## Goal

Ship it, and be able to keep it running. **Stage 0 production infrastructure** — one server
running the whole stack under Docker Compose, per
[../adr/0008-staged-hosting.md](../adr/0008-staged-hosting.md) — plus an automated build and
release pipeline, store submissions that survive review, observability that catches problems
before users report them, and complete licensing compliance.

This phase deliberately does **not** build cloud infrastructure. The trial serves ~100 testers
at roughly 90 routing requests a day; the AWS design in
[../DEPLOYMENT.md](../DEPLOYMENT.md) §6 is written down and waits for its trigger.

## Entry criteria

- Phase 9 merged; all quality reports committed with measured numbers.
- Apple Developer Program and Google Play Console accounts active.
- A domain with DNS control, a Hetzner account, and a Cloudflare account (free tier).
- Phase 1 task 10's measured serving RSS, so the instance size is chosen from data.

## Deliverables

```
infra/deploy/
├── docker-compose.prod.yml    # production override of the Phase 0 compose file
├── Caddyfile                  # TLS + static PMTiles serving
├── deploy.sh  backup.sh  restore.sh  build-server.sh
├── .env.prod.example
└── runbooks/  incident.md  deploy.md  rollback.md  tile-rebuild.md
              backup-restore.md  scaling.md  stage-1-migration.md
.github/workflows/  release-mobile.yml  release-api.yml  nightly-e2e.yml
docs/release/
├── store-listing.md  privacy-policy.md  terms.md  attribution.md
├── release-checklist.md  support.md
└── LICENSES.md (generated)
```

## Tasks

### 1. Stage 0 production: one server

Provision one Hetzner ARM server — `CAX31` (8 vCPU, 16 GB, 160 GB NVMe) unless Phase 1's
measured RSS says otherwise, `CAX41` for all seven regions. Size it from data, not from this
sentence; the resize is a reboot, so starting small is cheap.

`docker-compose.prod.yml` is a **production override of the Phase 0 compose file**, not a new
stack — same containers, different operational posture: no dev bind mounts, `restart: unless-stopped`,
per-container memory limits matching [../DEPLOYMENT.md](../DEPLOYMENT.md) §3, log rotation,
and healthchecks on every service.

- **Caddy** terminates TLS with automatic certificates and serves the PMTiles archive as static
  files with **HTTP range requests enabled** — PMTiles is entirely range requests, and the
  failure mode is a blank map with no error, so assert it explicitly.
- **Cloudflare free tier** in front for CDN caching, DDoS protection and DNS.
- **Secrets** in a root-owned `.env.prod` (mode 600) injected at runtime, never in images or
  the repo. `.env.prod.example` documents every key.
- **Host hardening**: SSH keys only, no root login, `ufw` allowing 22/80/443 only, unattended
  security upgrades, fail2ban. Docker binds service ports to localhost so only Caddy is public.

**Done when** the stack comes up from a clean server via `deploy.sh`, TLS is valid, tiles serve
with range requests confirmed, and no container port is reachable from outside except Caddy's.

### 2. Off-box builds

Planetiler wants ~1.5× the PBF size in RAM and 5–10× in temporary disk, and GraphHopper's
import peak exceeds its serving footprint. A rebuild on the serving box would starve
GraphHopper or OOM.

`build-server.sh` creates an ephemeral Hetzner server, runs `infra/pipeline.sh` (Phase 1) for
the configured regions, publishes versioned artifacts to the Storage Box, and **destroys the
server**. Hourly billing puts a weekly ~1-hour build at roughly €0.50/mo.

`deploy.sh` pulls the new artifacts, unpacks alongside the current ones, and swaps a symlink
before restarting GraphHopper — the zero-downtime reimport pattern from Phase 1 task 11.
Rollback is swapping the symlink back.

**Done when** a full build runs unattended on an ephemeral server, artifacts land on the
Storage Box, the serving box adopts them with under 30 s of routing downtime, and rollback is
demonstrated.

### 3. Backups — the thing that makes one box acceptable

One disk holds **irreplaceable user data**: recorded rides cannot be regenerated from anything.
Graph, tiles and containers are all rebuildable, so backups cover Postgres and secrets only.

- Nightly `pg_dump`, encrypted, to the Storage Box, 30-day retention, with a cron-driven
  freshness check that alerts if the newest dump is over 26 hours old.
- Hetzner snapshot backups enabled for whole-volume recovery.
- `restore.sh` restores from a chosen dump into a clean database.

**Done when** a restore has been performed onto a fresh server and timed, and the timing is
recorded in `runbooks/backup-restore.md`. An untested backup is a hope, not a backup — and on
a single box it is the only thing standing between a disk failure and losing every tester's
rides.

### 4. API deployment pipeline

`release-api.yml`: on a tag, run the full test suite, build a multi-arch (ARM64) image, push to
GHCR, then deploy over SSH by pulling the new tag and recreating the container. Migrations run
as a pre-deploy step and must be **backward compatible** — keep the rule even on one box,
because it is what makes rollback possible without a database restore.

Deploying the API recreates one container and takes a few seconds. GraphHopper is the only
service with a meaningful restart gap (graph load), which is why artifact swaps are separated
from code deploys in task 2.

Document rollback in `runbooks/rollback.md`: image rollback is re-pointing to the previous tag;
migration rollback needs a forward fix, which is why backward compatibility is a rule.

**Done when** a tagged release deploys end to end, the API is back in seconds, and an image
rollback is demonstrated.

### 5. Mobile build and release pipeline

`release-mobile.yml` using EAS:

- `development` — dev client, internal distribution
- `preview` — internal testers, staging API, ad-hoc/internal track
- `production` — store builds, production API

Automate version and build numbers from the tag. Configure **EAS Update** channels mapped to
release channels for JS-only fixes, with the discipline that native changes and anything
touching permissions require a store release. Document which is which in
`runbooks/deploy.md`, because getting this wrong ships a broken binary that no OTA can fix.

Set up code signing: App Store Connect API key and Play service account in CI secrets.

**Done when** a tag produces signed builds on both platforms and uploads them to TestFlight
and the Play internal track automatically.

### 6. Store submission

**App Store:**
- Listing, keywords, description, and 6.7"/5.5" screenshots for every locale.
- Privacy nutrition labels: location (app functionality, linked to identity only when signed
  in), identifiers, diagnostics. These must match the Phase 9 egress audit exactly — a
  mismatch is a rejection and, worse, a false statement.
- **Background location justification**: a written explanation plus a demo video showing
  turn-by-turn continuing with the screen locked. Apple rejects background location without
  a demonstrated need; this is the single most common rejection for navigation apps.
- Sign in with Apple present (Phase 8), account deletion reachable in-app (Phase 8).
- Export compliance: HTTPS only, standard cryptography exemption.

**Google Play:**
- Listing, screenshots, feature graphic per locale.
- Data safety form matching the egress audit.
- **Background location declaration form** plus a demo video — Play requires a separate
  review for `ACCESS_BACKGROUND_LOCATION` and it takes days, so submit it early.
- Foreground service type declaration (`location`) with justification.
- Target API level compliance for the current requirement.

Both stores: privacy policy and terms hosted at stable URLs, a support contact, and an age
rating.

**Done when** both submissions pass review and builds are live on TestFlight and the Play
internal track.

### 7. Licensing compliance

Close out the checklist from [../DATA-SOURCES.md](../DATA-SOURCES.md) §4 — every item is a
blocking release criterion:

- [ ] `© OpenStreetMap contributors` on every map screen, no more than one tap away.
- [ ] An in-app "Data sources & licences" screen with links to `openstreetmap.org/copyright`
      and the ODbL text.
- [ ] SRTM elevation credited to NASA/USGS.
- [ ] `LICENSES.md` **generated** from the dependency tree (not hand-written, so it cannot
      drift) and shipped in-app.
- [ ] Exported GPX carries the ODbL attribution comment.
- [ ] Store descriptions carry the OSM credit.
- [ ] A written decision on derived-database distribution — v1 keeps the graph and tiles
      internal, so share-alike stays dormant while attribution still applies. Record it in
      `docs/release/attribution.md`.

Add a CI check asserting the attribution string is present in the built bundle. Attribution
that gets refactored away silently is the realistic failure mode here.

**Done when** every item is checked and the CI assertion passes.

### 8. Observability

- **Sentry** for mobile and API: releases, source maps, symbolication, alerting on crash-rate
  regression. Location scrubbed from breadcrumbs (Phase 9).
- **Metrics**: Prometheus and Grafana as two more containers on the same box, scraping the
  API's `/metrics` and GraphHopper's JVM metrics, with dashboards for request rate, latency
  percentiles, error rate, cache hit ratio, routing health and database connections. Add host
  metrics (node-exporter) — on a single box, **disk and memory pressure are the failure modes
  that actually bite**, and they are invisible without them.
- **Alerts** with defined thresholds and an on-call destination: API 5xx > 1% for 5 min,
  `/routes/plan` p95 > 2 s, GraphHopper unreachable, database connections > 80%,
  **disk > 80%**, **host memory > 85%**, **newest backup older than 26 h**, certificate expiry
  < 14 days. The last three are single-box-specific and are the ones most likely to save you.
- **Product analytics**, privacy-preserving and opt-in: routes planned per preference,
  navigation completion rate, offline region downloads, crash-free sessions. No coordinates,
  ever. The preference distribution is the single most valuable number for tuning Phase 1's
  models, so make sure it is collected.
- **Uptime monitoring** on `/v1/health` from multiple regions, with a public status page.

**Done when** dashboards show live data, a deliberately triggered alert reaches the on-call
destination, and the status page is live.

### 9. Runbooks

Write them for the person woken at 3 a.m. who did not build this: `incident.md` (triage,
escalation, comms), `deploy.md`, `rollback.md`, `tile-rebuild.md` (the weekly ephemeral build
and its failure modes), `backup-restore.md`, `scaling.md` (adding a region, resizing the box),
and `stage-1-migration.md` — a written outline of the move to AWS with its trigger conditions,
so the decision is recognised when it arrives rather than improvised under load. Plus key and
secret rotation.

Validate them by **having someone who did not write them follow them** on staging. A runbook
that has never been executed is fiction.

**Done when** each runbook has been executed once on staging by someone other than its author.

### 10. Beta programme

TestFlight and Play internal testing with 20–50 real cyclists across the v1 regions,
recruited from cycling forums and local clubs. Give them a structured feedback form focused
on the question only they can answer: **was the route one you would have chosen?** In-app
feedback with an optional route id attached, so a complaint about a bad route can be
reproduced exactly.

Run for at least two weeks. Triage into: release blockers, v1.0.1 fixes, and v1.1 backlog.
Feed every "the routing sent me somewhere silly" report into Phase 1's corridor suite as a
new test case — that is how route quality compounds instead of drifting.

**Done when** the beta has run two weeks, feedback is triaged, and all blockers are fixed.

### 11. Launch

Final `docs/release/release-checklist.md` covering: all quality reports green, licensing
complete, store metadata final, monitoring live, runbooks validated, support channel staffed,
rollback tested, **database restore verified on a fresh server**, and a load test at 3×
expected trial traffic (which, at ~90 requests/day, is a low bar — run it anyway to confirm
nothing is pathologically slow under concurrency).

Staged rollout: 10% → 50% → 100% over a week on Play, phased release on the App Store, with
crash rate, error rate **and host memory/disk** watched at each step and a documented abort
condition. On one box, saturation is a real abort trigger, not a theoretical one.

**Done when** the app is live on both stores at 100% rollout with crash-free sessions ≥ 99.5%.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Infra | Full stack from a clean server via `deploy.sh` | Throwaway Hetzner box |
| Deploy | API redeploy; artifact swap; both rollbacks | Rehearsed on a second box |
| Load | 3× expected trial traffic, sustained 30 min | k6 |
| DR | **Restore onto a fresh server, timed** | Documented drill |
| Release | Tag → signed builds → store upload | Full dry run on staging |
| Beta | 20–50 riders, 2 weeks, structured feedback | Field |

## Acceptance criteria

- [ ] The whole stack comes up from a clean server via `deploy.sh`; no manual steps.
- [ ] No container port is publicly reachable except Caddy's; host hardening applied.
- [ ] Tiles serve with HTTP range requests confirmed working through Cloudflare.
- [ ] Builds run on an ephemeral server and are destroyed after; artifact swap < 30 s downtime.
- [ ] Tagged releases redeploy the API in seconds; image rollback demonstrated.
- [ ] **A restore onto a fresh server has been performed and timed**, and the time is recorded.
- [ ] Backup freshness, disk and memory alerts fire in test.
- [ ] Tagged releases produce signed mobile builds and upload to both stores automatically.
- [ ] Both store submissions pass review, including background-location justification.
- [ ] Every licensing checklist item complete; CI asserts attribution in the bundle.
- [ ] **No config in any environment references a public tile endpoint, public Photon or public Nominatim.** Tiles are ours everywhere; Nominatim remains only as a rate-limited fallback behind our proxy.
- [ ] Dashboards live; a test alert reaches on-call; status page public.
- [ ] Every runbook executed once by someone who did not write it, including `stage-1-migration.md` as a read-through.
- [ ] Load test passes at 3× expected trial traffic.
- [ ] Beta run for two weeks; all blockers fixed; feedback triaged.
- [ ] Live on both stores at 100% rollout with crash-free sessions ≥ 99.5%.

## Risks

| Risk | Mitigation |
| --- | --- |
| **Background location rejection** | Submit the Play declaration early (it takes days); prepare demo videos for both stores; the justification text is drafted in this phase, not improvised in a review appeal |
| Store review timing blocks launch | Submit to internal tracks in week 1 of the phase; treat review as a multi-week dependency |
| Infrastructure cost exceeds expectations | Stage 0 is ~€26/mo with a hard ceiling — there is nothing to autoscale into a surprise bill. Set a Hetzner spend alert anyway |
| **The single box dies and takes user rides with it** | Nightly off-box encrypted dumps, snapshot backups, freshness alerting, and a timed restore drill before the trial opens. This is the phase's most important risk |
| **A rebuild starves the serving stack** | Builds never run on the serving box; ephemeral builder only, enforced by `build-server.sh` |
| Trial succeeds faster than expected and one box saturates | Resize is a reboot (`CAX31` → `CAX41`); beyond that, `stage-1-migration.md` and the AWS design are already written |
| Stage 1 never gets built because Stage 0 "works fine" | That is a legitimate outcome, not a failure — the triggers in DEPLOYMENT.md §1 exist so the decision is made on data rather than drift |
| Beta feedback arrives after launch commitment | Run the beta in parallel with store review, not after it |

## Exit criteria

Vélo Carte is live on one well-backed-up server, monitored, operable by someone other than its
authors, and legally compliant, for about €26 a month. Beta feedback is triaged into a v1.1
backlog — starting with offline routing, which Phase 7 deliberately deferred. The Stage 1
migration waits on its trigger, designed and unbuilt.
