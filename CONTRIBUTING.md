# Contributing

## Branches and PRs

- One phase, one branch, one PR. Branch names match the plan file: `phase-00-foundations`,
  `phase-01-routing-engine`, etc. Do not begin a downstream phase's work inside an
  upstream phase's PR.
- A phase is done when its plan's acceptance criteria are all met and CI is green. A phase
  that leaves CI red is not done.
- If reality contradicts a plan while you're implementing it, append a `## Deviations`
  section to that plan file explaining what changed and why, rather than silently doing
  something else.

## Commits

Conventional-commits-style subject lines, imperative mood:

```
feat: add route preference selector
fix: correct antimeridian handling in destinationPoint
test: cover key-parity check for locale files
docs: record Phase 0 deviations
```

## Running a single test

```bash
# a package (Vitest)
pnpm --filter shared test -- src/schemas.test.ts
pnpm --filter geo test -- src/polyline.test.ts

# the api (Vitest)
pnpm --filter api test -- src/health/health.service.test.ts

# the api's Testcontainers integration suite (needs Docker)
pnpm --filter api test:integration

# the mobile app (Jest)
pnpm --filter mobile test -- src/lib/i18n/units.test.ts
```

## Before opening a PR

```bash
pnpm verify   # lint && typecheck && test, across every package
```

CI runs the same command plus `expo-doctor` and a Testcontainers/Postgres-backed
integration pass — if `pnpm verify` is green locally, CI should be too.

## Code review checklist for reviewers

- Does the change match [docs/API-CONTRACT.md](docs/API-CONTRACT.md)? If not, was the
  contract doc updated in the same PR?
- Coordinate order (`[lon, lat]`) and SI units, everywhere.
- Every new user-facing string added to `en`, `fr` and `de`.
- No `fetch()` outside `apps/mobile/src/lib/api/`; no cross-app imports between
  `apps/mobile` and `apps/api`.
- Tests that actually exercise the acceptance criteria in the phase's plan file, not just
  a smoke test.
