# ADR 0008 — Staged hosting: one server now, AWS when revenue justifies it

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 1, 2, 3, 10

## Context

Vélo Carte needs somewhere to run before it needs somewhere to scale. The first real
deployment serves a **~100-person beta** (Phase 10 task 8) with no revenue behind it. A
conventional cloud design for that workload — load balancer, managed database, managed cache,
CDN, autoscaling — came out at roughly **$340/mo**, almost all of it buying redundancy and
elasticity that 90 routing requests a day does not need.

At the same time, the design cannot be a dead end: if the beta works and subscriptions follow,
the path to a real launch must not require rewriting the application.

## Decision

Stage the hosting, with explicit triggers between stages.

**Stage 0 — trial (build this now).** One Hetzner ARM server (`CAX31`: 8 vCPU, 16 GB, 160 GB
NVMe) running the whole stack under Docker Compose: Caddy for TLS and static PMTiles, the
NestJS API, GraphHopper, PostgreSQL/PostGIS and Redis. Cloudflare's free tier in front for TLS,
caching and DDoS. One country loaded rather than all seven. Builds run on an ephemeral server
and ship artifacts in. **~€26/mo.**

**Stage 1 — public launch (designed, not built).** AWS with CDK: Fargate for the API, one EC2
instance for GraphHopper, RDS, ElastiCache, S3 + CloudFront. Trigger: paying subscribers, or
sustained traffic above ~1k DAU. ~$270–340/mo.

**Stage 2 — growth.** Region-sharded routing; tiles move to Cloudflare R2. Trigger: CDN egress
above ~$200/mo. ~$800–900/mo.

**No infrastructure code is written for Stage 1 until its trigger fires.**

## Why this works without trapping us

The application never learns which stage it is in:

- The mobile app only ever calls our API, so the backend can move hosts without an app release.
- `RoutingProvider` (Phase 2) isolates the routing engine, so the engine or its host can change
  behind an interface.
- The map style is served from the API rather than bundled, so tiles can move from Caddy to a
  CDN to R2 without an app release — this is the change that makes stage migration invisible.
- Stage 0 production is the Phase 0 `docker-compose.yml` plus a production override, so Stage 0
  costs almost no engineering beyond what local development already needs.
- Both stages build artifacts off-box and swap an immutable pointer, so the deployment shape
  does not change either.

## Consequences

- **No redundancy at Stage 0.** Box loss means downtime until restore; deploys cause a brief
  gap. Acceptable for ~100 testers given the app's offline route cache and existing
  `routing-unavailable` handling — and the first thing Stage 1 fixes.
- **Backups become critical rather than routine.** Recorded rides are irreplaceable and live on
  one disk. Nightly encrypted `pg_dump` off-box, snapshot backups, and a restore drill *before*
  the trial opens.
- **Builds must stay off the serving box.** Planetiler wants ~1.5× the PBF in RAM and 5–10× in
  temp disk; an in-place rebuild would starve GraphHopper.
- **Region scope becomes the memory dial**, which is a useful property rather than a limitation:
  `regions.yml` already makes it config.
- Migrating to Stage 1 later is real work (CDK stacks, data migration, DNS cutover) — but it is
  work done with revenue and real traffic data, rather than guessed at now.

## Alternatives rejected

- **AWS from day one** (the first version of this plan). ~12× the cost for redundancy and
  elasticity the trial does not need. The design is kept as Stage 1 rather than discarded.
- **Hosted GraphHopper Directions API.** Counter-intuitively the most expensive option: custom
  models — the product thesis — are Premium-only at €384/mo, more than all of Stage 1 and ~15×
  Stage 0, with bbox-limited coverage per plan. It would not even remove the OSM pipeline, since
  tiles and the named-route index need the extracts regardless. See
  [0003-graphhopper.md](0003-graphhopper.md).
- **Kubernetes (k3s or managed).** An orchestration tax for one stateful and one stateless
  service. Docker Compose is the right size for one box.
- **Oracle Cloud free tier.** 4 ARM cores and 24 GB RAM free is genuinely attractive, but
  capacity availability is unreliable and free-tier accounts can be reclaimed. Not a place to
  put irreplaceable user data.
- **Cheap high-RAM VPS providers (Contabo and similar).** Lower headline price, but GraphHopper
  is mmap-heavy and random-read-bound; their I/O reputation makes that a poor trade for the one
  workload that actually needs the disk.
- **Fly.io / Railway / Render.** Good developer experience, but large-memory instances are
  priced well above Hetzner and persistent-volume semantics complicate the graph artifact swap.
