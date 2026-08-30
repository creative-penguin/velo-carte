# Execution Plans

One file per phase. Each is written so an agent can pick it up cold, read it alongside
[../ARCHITECTURE.md](../ARCHITECTURE.md), [../API-CONTRACT.md](../API-CONTRACT.md),
[../DATA-SOURCES.md](../DATA-SOURCES.md), [../I18N.md](../I18N.md) and
[../DEPLOYMENT.md](../DEPLOYMENT.md), and implement the phase without re-deriving
design decisions.

| Phase | Plan | Depends on | Delivers |
| --- | --- | --- | --- |
| 0 | [Foundations & monorepo scaffold](phase-00-foundations.md) | — | Workspace, tooling, CI, shared types |
| 1 | [Routing engine, profiles & tiles](phase-01-routing-engine.md) | 0 | GraphHopper + 5 custom models + route-quality harness + dev vector tiles |
| 2 | [Backend API](phase-02-backend-api.md) | 0, 1 | NestJS: routing, geocoding, stats, PostGIS schema |
| 3 | [Mobile shell & map](phase-03-mobile-shell.md) | 0, 1 (tiles) | Expo dev client, MapLibre map, location, navigation shell |
| 4 | [Search & route planning UX](phase-04-route-planning.md) | 2, 3 | Search, waypoints, alternatives, elevation, save |
| 5 | [Turn-by-turn navigation](phase-05-navigation.md) | 4 | Guidance, voice, snapping, rerouting, background |
| 6 | [Ride recording, history & GPX](phase-06-rides-and-gpx.md) | 5 | Recording, stats, history, GPX import/export |
| 7 | [Offline maps & region packs](phase-07-offline.md) | 1, 3 | Tiles at scale + CDN, region download manager, cached routes |
| 8 | [Accounts, sync & settings](phase-08-accounts-sync.md) | 2 | Password + social auth, identity linking, sync, deletion |
| 9 | [Quality: testing, a11y, i18n, perf](phase-09-quality.md) | 4–8 | E2E, a11y, i18n audit, perf budgets |
| 10 | [Release & operations](phase-10-release-ops.md) | 9 | Single-box deploy, EAS pipeline, store submission, observability, licensing |

## Plan structure

Every plan has the same sections, in this order:

1. **Goal** — one paragraph, what exists at the end that did not exist before
2. **Entry criteria** — what must be true before starting
3. **Deliverables** — the file tree this phase creates
4. **Tasks** — numbered, each with *what*, *where*, and a **Done when** condition
5. **Interfaces** — contracts this phase must honour or publish
6. **Test plan** — what is tested and how
7. **Acceptance criteria** — a mechanically checkable checklist
8. **Risks** — phase-specific, with mitigations
9. **Exit criteria** — the handoff to downstream phases

## Rules for the executing agent

- Work on a branch named `phase-NN-<slug>`; one phase, one PR.
- Do not start a downstream phase's work inside this phase's PR. If you find a blocker
  that belongs to another phase, note it under `## Deviations` and raise it.
- Every acceptance criterion needs a test, a script, or a CI check that proves it. "It
  works on my device" closes nothing.
- If reality contradicts the plan, append a `## Deviations` section to the plan file in
  the same PR explaining what changed and why. Do not silently diverge.
- Every user-facing string goes through `t()` in `en`, `fr` and `de` as part of the phase
  that introduces it. Lint will fail the build otherwise.
- Pin exact dependency versions. Version ranges in this repo cause the failure modes we
  can least afford: a native module drifting under a pinned Expo SDK.
