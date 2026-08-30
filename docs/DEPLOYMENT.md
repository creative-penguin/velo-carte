# Deployment & hosting

Cost figures checked **August 2026**. Every sizing number here is a **hypothesis** until
Phase 1 measures real RSS and latency against a real extract — see §8.

---

## 1. The staged approach

Vélo Carte's hosting is staged deliberately. Building cloud infrastructure to serve
subscriptions that do not exist yet is waste; so is discovering at 10k users that the design
cannot grow. The answer is a small first stage with a documented migration and explicit
triggers.

| Stage | When | Design | Cost |
| --- | --- | --- | --- |
| **0 — Trial** | Now. ~100 testers | One Hetzner box, Docker Compose, one country | **~€26/mo** |
| **1 — Public launch** | Trigger: paying subscribers, or sustained >1k DAU | AWS + CDK: Fargate API, EC2 routing, S3/CloudFront | ~$270–340/mo |
| **2 — Growth** | Trigger: CDN egress >$200/mo (≈2.3 TB) | Region-sharded routing; tiles to Cloudflare R2 | ~$800–900/mo |

**Phase 10 builds Stage 0 only.** Stage 1 is designed (§6) but no infrastructure code is
written until its trigger fires.

---

## 2. What actually constrains the trial

At 100 testers the workload is trivial: roughly 30 daily riders × 3 route plans ≈ **90 routing
requests per day**, under 0.01 rps. CPU, bandwidth and database size are all noise.

**The only real constraint is GraphHopper's memory**, and the largest lever on it is not the
instance size — it is **how much of the map is loaded**. `infra/graphhopper/regions.yml`
already makes that a config change.

### Run the trial on one country

v1 covers seven countries (~13 GB of PBF). A trial should load the region its testers are
actually in — France, say, at ~4.5 GB — which roughly halves every figure below. Adding DACH
later is a config change and a rebuild, not a re-architecture.

---

## 3. Stage 0 — the single box

```
                    Cloudflare (free: TLS, CDN, DDoS)
                                 │
                    ┌────────────▼─────────────┐
                    │  Hetzner CAX31 (ARM)     │
                    │  8 vCPU · 16 GB · 160 GB │
                    │                          │
                    │  Caddy ── TLS + PMTiles  │
                    │    │                     │
                    │  NestJS API              │
                    │    ├── GraphHopper       │
                    │    ├── PostgreSQL/PostGIS│
                    │    └── Redis             │
                    └──────────┬───────────────┘
                               │ nightly pg_dump
                    Hetzner Storage Box (1 TB)
                               ▲
                    build artifacts (graph + PMTiles)
                               │
              ephemeral build server, ~1 h/week, then destroyed
```

### Memory budget — France, LM-only, MMAP storage

| Container | RAM |
| --- | --- |
| GraphHopper (France, landmarks on 2–3 profiles) | 6–8 GB |
| PostgreSQL + PostGIS | 1.5 GB |
| NestJS API | 0.75 GB |
| Redis | 0.25 GB |
| Caddy (TLS + static PMTiles) | 0.25 GB |
| OS, Docker, headroom | 1.5 GB |
| **Total** | **~10–12 GB** |

### Disk

| Item | GB |
| --- | --- |
| France PBF (retained for rebuilds) | 5 |
| GraphHopper graph | 6–8 |
| PMTiles archive | 3–4 |
| Postgres data | 5 |
| Docker images, logs | 10 |
| **Total** | **~29–32 GB** |

**One `CAX31` (8 vCPU ARM, 16 GB, 160 GB NVMe) covers this** — roughly 4 GB of memory headroom and 130 GB of disk spare. Use `CAX41`
(16 vCPU, 32 GB, 320 GB) for all seven countries or more comfort. Resizing is a reboot, so
starting small is low-risk.

ARM is free savings here: GraphHopper, Planetiler and Node all run fine on ARM64, and
Hetzner's ARM line is its best value per GB.

Hetzner's EU data centres also put user data in the right jurisdiction by default — v1 regions
and testers are European.

---

## 4. Stage 0 cost

| Item | €/mo |
| --- | --- |
| Hetzner `CAX31` (16 GB, 160 GB NVMe) | ~17 |
| Hetzner automated backups (+20%) | ~3.50 |
| Storage Box BX11 (1 TB — pg_dump + build artifacts) | ~4 |
| Ephemeral build server (hourly billing, ~1 h/week) | ~0.50 |
| Domain | ~1 |
| Cloudflare free tier (TLS, CDN, DDoS) | 0 |
| Sentry / Resend free tiers | 0 |
| **Total** | **~€26 (~$28)** |

All seven countries on a `CAX41`: ~€40/mo.

*(Hetzner repriced its ARM line upward ~30% in June 2026; these are post-increase figures.)*

---

## 5. Two rules that make one box viable

### 5.1 Build off-box, always

Planetiler needs ~1.5× the PBF size in RAM and **5–10× in temporary disk**; GraphHopper's
import peak exceeds its serving footprint. Running either on the serving box would starve
GraphHopper and risk an OOM mid-rebuild.

`infra/pipeline.sh` (Phase 1) therefore runs on an **ephemeral Hetzner server created for the
build and destroyed after it**. Hourly billing makes a weekly ~1-hour build cost roughly €0.50
a month. It publishes versioned artifacts to the Storage Box; the serving box pulls them and
swaps a symlink — the zero-downtime reimport pattern Phase 1 task 11 already specifies.

This also keeps both stages identical in shape: build elsewhere, ship an immutable artifact,
swap a pointer.

### 5.2 Backups are what make single-box acceptable

One box means one disk holding **irreplaceable user data**. Recorded rides cannot be
regenerated from anything. Non-negotiable:

- Nightly `pg_dump` to the Storage Box, encrypted, 30-day retention.
- Hetzner snapshot backups enabled for fast whole-volume recovery.
- **A restore drill before the trial opens, not after.** Phase 10 already carries "database
  restore tested and timed" as a blocking criterion; it matters more here than it would on RDS.

Everything else on the box — graph, tiles, containers — is rebuildable from source, so backups
only need to cover Postgres and the secrets file.

### 5.3 Accepted trade-offs, stated plainly

No redundancy. Box loss means downtime until restore; deploys cause a brief gap. With ~100
testers, the app's offline route cache and its existing `routing-unavailable` handling, that is
acceptable — but it is a deliberate choice, not an oversight, and it is the first thing Stage 1
fixes.

---

## 6. Stage 1 — AWS + CDK (designed, not built)

When the trigger fires, the same containers move to AWS with CDK as the IaC tool: TypeScript
shares the monorepo toolchain, and infra can import region slugs and coverage bboxes from
`@velo/shared` instead of duplicating them as strings.

| Component | Servers to manage |
| --- | --- |
| GraphHopper | **1 EC2** (Graviton, local NVMe, Spot + on-demand fallback) |
| API | 0 — 2 Fargate ARM tasks (AZ redundancy, not load) |
| Postgres / Redis | 0 — RDS + ElastiCache |
| Tiles | 0 — S3 + CloudFront |
| Build pipeline | 0 — weekly Spot task |

Stacks split by rate of change so a routine API deploy never touches the database:
`network`, `data`, `routing`, `api`, `tiles`, `pipeline`, `observability`, with typed
per-environment config. GitHub Actions authenticates by **OIDC role assumption**, never
long-lived keys, and `cdk-nag` runs in CI so security findings are build failures.

**Three cost traps to design around at Stage 1, not discover:** ElastiCache Serverless has a
~$90/mo floor versus $12 for a `t4g.micro` node; NAT Gateway is ~$33/mo *per AZ* plus data
processing (use one NAT plus gateway VPC endpoints); and Savings Plans cover ~40% of compute
but should be bought only after the instance size is confirmed.

---

## 7. Decisions recorded elsewhere

- **Why not hosted GraphHopper.** Custom models — the entire product thesis — are gated to the
  Premium plan at €384/mo: more than the whole Stage 1 design and ~15× Stage 0. Hosted custom
  profiles are also bbox-restricted per plan, and going hosted would not remove the OSM
  pipeline anyway, since tiles and the named-route index both need the extracts regardless.
  See [adr/0003-graphhopper.md](adr/0003-graphhopper.md).
- **Why staged, and what was rejected.** See [adr/0008-staged-hosting.md](adr/0008-staged-hosting.md).
- **Why our own tiles.** See [adr/0006-tiles.md](adr/0006-tiles.md).

### Deliberately not doing

Kubernetes (an orchestration tax for one stateful and one stateless service), managed
everything at Stage 0 (the whole point is that €26 buys a working trial), multi-region, and
any CDK code before its trigger fires.

---

## 8. Sizing is provisional

Every number above is an estimate. Phase 1 task 10 measures real serving RSS, import peak
memory and p95 latency per profile, and Phase 1 task 8 records tile build time and output
size. **`DEPLOYMENT.md` is updated from those measurements before the trial opens.**

The `CAX31` → `CAX41` step is deliberately a one-click resize, so a measurement that comes in
high costs €15/mo and a reboot rather than a redesign.
