# Phase 10 — Release & operations

**Estimate:** 6–8 days · **Depends on:** Phase 9 · **Branch:** `phase-10-release-ops`

## Goal

Ship it, and be able to keep it running. Production infrastructure, an automated build and
release pipeline, store submissions that survive review, observability that catches problems
before users report them, and complete licensing compliance.

## Entry criteria

- Phase 9 merged; all quality reports committed with measured numbers.
- Apple Developer Program and Google Play Console accounts active.
- A domain, DNS control, and production cloud accounts provisioned.

## Deliverables

```
infra/deploy/
├── docker-compose.prod.yml   terraform/   nginx/   backup/
└── runbooks/  incident.md  deploy.md  rollback.md  tile-rebuild.md  scaling.md
.github/workflows/  release-mobile.yml  release-api.yml  nightly-e2e.yml
docs/release/
├── store-listing.md  privacy-policy.md  terms.md  attribution.md
├── release-checklist.md  support.md
└── LICENSES.md (generated)
```

## Tasks

### 1. Production infrastructure

Size the fleet from the numbers Phase 1 measured, not from guesses:

- **API**: 2+ instances behind a load balancer, health-checked, zero-downtime rolling deploys.
- **GraphHopper**: one instance per region group, sized to the measured RSS per extract, behind
  a routing gateway in the API that selects the instance by request bbox. This is what makes
  adding a region an infrastructure change rather than an application change.
- **PostgreSQL**: managed, with automated backups, PITR, and a **restore that has actually been
  tested** — an untested backup is a hope, not a backup.
- **Redis**: managed, for caches and rate limiting.
- **Photon**: self-hosted per ADR 0005, with a scheduled index rebuild. The public instance
  must not be reachable from production config.
- **Tiles**: per-region PMTiles on object storage + CDN from Phase 7, rebuilt weekly by `infra/pipeline.sh` together with the routing graphs.

Terraform or equivalent for everything; no click-ops, because the thing you configured by
hand at 2 a.m. is the thing nobody can reproduce. Confirm the tile CDN serves HTTP range
requests correctly in production — PMTiles depends entirely on them, and the failure mode is
a blank map with no error.

Secrets in a managed secret store, injected at runtime, never in images or the repo.

**Done when** staging and production are provisioned from code, a database restore is
demonstrated, and no production config references a public third-party endpoint.

### 2. API deployment pipeline

`release-api.yml`: on a tag, run the full test suite, build a multi-arch image, push to the
registry, deploy to staging, run smoke tests, then deploy to production behind a manual
approval. Migrations run as a pre-deploy step and must be backward compatible — old
instances serve traffic during a rolling deploy, so a migration that breaks them takes the
site down.

Document rollback in `runbooks/rollback.md`: image rollback is immediate; migration rollback
needs a forward fix, which is why backward compatibility is a rule and not a preference.

**Done when** a tagged release deploys to production with zero downtime and a rollback is
demonstrated on staging.

### 3. Mobile build and release pipeline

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

### 4. Store submission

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

### 5. Licensing compliance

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

### 6. Observability

- **Sentry** for mobile and API: releases, source maps, symbolication, alerting on crash-rate
  regression. Location scrubbed from breadcrumbs (Phase 9).
- **Metrics**: Prometheus scraping the API's `/metrics` plus GraphHopper JVM metrics, with
  Grafana dashboards for request rate, latency percentiles, error rate, cache hit ratio,
  routing upstream health, and database connections.
- **Alerts** with defined thresholds and an on-call destination: API 5xx > 1% for 5 min,
  `/routes/plan` p95 > 2 s, GraphHopper unreachable, database connections > 80%, disk > 85%,
  certificate expiry < 14 days.
- **Product analytics**, privacy-preserving and opt-in: routes planned per preference,
  navigation completion rate, offline region downloads, crash-free sessions. No coordinates,
  ever. The preference distribution is the single most valuable number for tuning Phase 1's
  models, so make sure it is collected.
- **Uptime monitoring** on `/v1/health` from multiple regions, with a public status page.

**Done when** dashboards show live data, a deliberately triggered alert reaches the on-call
destination, and the status page is live.

### 7. Runbooks

Write them for the person woken at 3 a.m. who did not build this: `incident.md` (triage,
escalation, comms), `deploy.md`, `rollback.md`, `tile-rebuild.md` (the weekly pipeline and
its failure modes), `scaling.md` (adding a region or a GraphHopper instance), plus database
restore, key rotation and secret rotation.

Validate them by **having someone who did not write them follow them** on staging. A runbook
that has never been executed is fiction.

**Done when** each runbook has been executed once on staging by someone other than its author.

### 8. Beta programme

TestFlight and Play internal testing with 20–50 real cyclists across the v1 regions,
recruited from cycling forums and local clubs. Give them a structured feedback form focused
on the question only they can answer: **was the route one you would have chosen?** In-app
feedback with an optional route id attached, so a complaint about a bad route can be
reproduced exactly.

Run for at least two weeks. Triage into: release blockers, v1.0.1 fixes, and v1.1 backlog.
Feed every "the routing sent me somewhere silly" report into Phase 1's corridor suite as a
new test case — that is how route quality compounds instead of drifting.

**Done when** the beta has run two weeks, feedback is triaged, and all blockers are fixed.

### 9. Launch

Final `docs/release/release-checklist.md` covering: all quality reports green, licensing
complete, store metadata final, monitoring live, runbooks validated, support channel staffed,
rollback tested, database backup verified, and a load test at 3× expected launch traffic.

Staged rollout: 10% → 50% → 100% over a week on Play, phased release on the App Store, with
crash rate and error rate watched at each step and a documented abort condition.

**Done when** the app is live on both stores at 100% rollout with crash-free sessions ≥ 99.5%.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Infra | Provision from scratch into a clean account | Terraform plan/apply on a throwaway env |
| Deploy | Zero-downtime rolling deploy; rollback | Staging rehearsal |
| Load | 3× expected launch traffic, sustained 30 min | k6 |
| DR | Database restore from backup; region rebuild from scratch | Documented drill |
| Release | Tag → signed builds → store upload | Full dry run on staging |
| Beta | 20–50 riders, 2 weeks, structured feedback | Field |

## Acceptance criteria

- [ ] Staging and production provisioned entirely from code.
- [ ] Tagged releases deploy the API with zero downtime; rollback demonstrated.
- [ ] Tagged releases produce signed mobile builds and upload to both stores automatically.
- [ ] Both store submissions pass review, including background-location justification.
- [ ] Every licensing checklist item complete; CI asserts attribution in the bundle.
- [ ] **No config in any environment references a public tile endpoint, public Photon or public Nominatim.** Tiles are ours everywhere; Nominatim remains only as a rate-limited fallback behind our proxy.
- [ ] Dashboards live; a test alert reaches on-call; status page public.
- [ ] Every runbook executed once on staging by someone who did not write it.
- [ ] Database restore tested and timed.
- [ ] Load test passes at 3× expected launch traffic.
- [ ] Beta run for two weeks; all blockers fixed; feedback triaged.
- [ ] Live on both stores at 100% rollout with crash-free sessions ≥ 99.5%.

## Risks

| Risk | Mitigation |
| --- | --- |
| **Background location rejection** | Submit the Play declaration early (it takes days); prepare demo videos for both stores; the justification text is drafted in this phase, not improvised in a review appeal |
| Store review timing blocks launch | Submit to internal tracks in week 1 of the phase; treat review as a multi-week dependency |
| Infrastructure cost exceeds expectations | Model cost from Phase 1 and 7 measurements before provisioning; alert on spend; start with the three strongest regions |
| First real traffic overwhelms routing | Load test at 3×; autoscale the API; cache aggressively; the routing gateway can shed load per region |
| Nobody has tested a restore | Restore drill is a blocking acceptance criterion, not a to-do |
| Beta feedback arrives after launch commitment | Run the beta in parallel with store review, not after it |

## Exit criteria

Vélo Carte is live, monitored, operable by someone other than its authors, and legally
compliant. Beta feedback is triaged into a v1.1 backlog — starting with offline routing,
which Phase 7 deliberately deferred.
