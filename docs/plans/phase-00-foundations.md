# Phase 0 — Foundations & monorepo scaffold

**Estimate:** 3–4 days · **Depends on:** nothing · **Branch:** `phase-00-foundations`

## Goal

Turn an empty repository into a working pnpm monorepo where `pnpm install && pnpm verify`
passes from a clean clone: two applications scaffolded and booting, two shared packages,
a local Docker stack, and CI that runs lint, typecheck and tests on every push. Nothing
in this phase implements a product feature; everything downstream assumes it exists.

## Entry criteria

- Empty repo on branch `claude/cycling-app-action-plan-snobbw` with the docs in `docs/`.
- Node 22 LTS, pnpm 9, Docker and Docker Compose available.

## Deliverables

```
package.json  pnpm-workspace.yaml  tsconfig.base.json  .nvmrc  .editorconfig
.gitignore  .env.example  CLAUDE.md  CONTRIBUTING.md
apps/mobile/           # Expo app that boots to a placeholder screen
apps/mobile/src/lib/i18n/  # i18next + en/fr/de locale files + Intl formatters
apps/api/              # NestJS app that answers GET /v1/health
packages/shared/       # types + zod schemas from API-CONTRACT.md
packages/geo/          # pure geo helpers with LonLat branded types
infra/docker-compose.yml
.github/workflows/ci.yml
.claude/settings.json  # SessionStart hook so web agents get a ready environment
```

## Tasks

### 1. Workspace skeleton

Create `pnpm-workspace.yaml` covering `apps/*` and `packages/*`. Root `package.json` is
private, `"packageManager": "pnpm@9.x"`, with scripts that fan out via `pnpm -r`:

| Script | Does |
| --- | --- |
| `lint` | ESLint across all packages |
| `typecheck` | `tsc --noEmit` in every package |
| `test` | Vitest (packages, api) + Jest (mobile) |
| `verify` | `lint && typecheck && test` — the single command CI and humans run |
| `dev:stack` | `docker compose -f infra/docker-compose.yml up` |

Add `.nvmrc` (22), `.editorconfig`, and a `.gitignore` covering `node_modules`, `dist`,
`.expo`, `ios/`, `android/`, `*.local`, `.env`, `infra/graphhopper/data`, `infra/tiles/out`.

**Done when** `pnpm install` succeeds from a clean clone and `pnpm verify` exits 0.

### 2. TypeScript baseline

`tsconfig.base.json`: `strict: true`, `noUncheckedIndexedAccess: true`,
`exactOptionalPropertyTypes: true`, `moduleResolution: "bundler"`, `target: ES2022`, and
path aliases `@velo/shared`, `@velo/geo`. Each package extends it.

`noUncheckedIndexedAccess` is deliberate: this codebase indexes coordinate arrays
constantly and the compiler should force the bounds question every time.

**Done when** `pnpm typecheck` passes and `@velo/shared` resolves from both apps.

### 3. Lint and format

ESLint 9 flat config at the root with `typescript-eslint` (type-checked rules),
`eslint-plugin-import` (enforced ordering), and Prettier for formatting. Two custom rule
configurations that matter:

- `no-restricted-imports`: `apps/mobile` may not import from `apps/api`, and vice versa.
  They communicate only through `@velo/shared`.
- `no-restricted-syntax` in `apps/mobile`: ban `fetch(` outside `src/lib/api/`. Every
  network call goes through the generated client so auth, retries and error mapping are
  in exactly one place.

Add husky + lint-staged running Prettier and ESLint `--fix` on staged files.

**Done when** `pnpm lint` passes and a commit touching a TS file triggers the hook.

### 4. `packages/shared`

Transcribe [../API-CONTRACT.md](../API-CONTRACT.md) §1 into code. For every type, a zod
schema is the source of truth and the TypeScript type is inferred from it:

```ts
export const routePreferenceSchema = z.enum(['velo_first','balanced','fastest','quiet','gravel']);
export type RoutePreference = z.infer<typeof routePreferenceSchema>;
```

Files: `route.ts`, `geocode.ts`, `ride.ts`, `savedRoute.ts`, `user.ts`, `auth.ts`,
`problem.ts`, `index.ts`. Also export `PROBLEM_TYPES` as a const object matching the
API-CONTRACT error catalogue, so both sides reference the same string constants.

**Done when** every type in API-CONTRACT §1 and §2 has a schema, and a test round-trips a
representative fixture of each through `schema.parse`.

### 5. `packages/geo`

Pure functions, zero dependencies, 100% unit tested. This package is where coordinate
bugs get caught, so it is deliberately paranoid.

```ts
export type LonLat = readonly [number, number] & { readonly __brand: 'LonLat' };
export function lonLat(lon: number, lat: number): LonLat;  // validates ranges, throws
export function fromLatLon(lat: number, lon: number): LonLat;  // the ONLY place order flips
```

Plus: `haversineM`, `bearingDeg`, `destinationPoint`, `distanceToSegmentM`,
`nearestPointOnLine` (returns point, index and along-distance — the snapping primitive
Phase 5 needs), `simplifyDouglasPeucker`, `encodePolyline`/`decodePolyline` (precision 5
and 6, with elevation support for GraphHopper's 3-D polylines), `bboxOf`, `cumulativeDistances`,
`totalAscentDescent` (with a configurable noise threshold — raw SRTM sums produce absurd
ascent figures without one).

**Done when** all functions have unit tests including antimeridian and pole edge cases,
and `decodePolyline(encodePolyline(x)) ≈ x` is property-tested.

### 6. `apps/api` — NestJS skeleton

NestJS 11. Structure per [../ARCHITECTURE.md](../ARCHITECTURE.md) §2. This phase ships
only the cross-cutting scaffolding plus health:

- `ConfigModule` with a zod-validated env schema — the app refuses to boot on bad config
  rather than failing at first request.
- `HealthModule`: `GET /v1/health` per contract (routing reports `down` until Phase 1).
- Global `ZodValidationPipe`, a `ProblemDetailsFilter` emitting RFC 9457, a
  `LoggingInterceptor` with request ids (pino), Helmet, CORS, and `/v1` global prefix.
- `ThrottlerModule` with a default limit.
- Swagger at `/v1/docs` in non-production.

**Done when** `pnpm --filter api dev` boots, `curl localhost:3000/v1/health` returns the
contract shape, and a deliberately malformed request returns `problem+json`.

### 7. `apps/api` — database wiring

Docker Postgres 16 with PostGIS. Drizzle schema in `src/db/schema/`, drizzle-kit
migrations in `src/db/migrations/`. Migration `0000_init.sql` runs
`CREATE EXTENSION IF NOT EXISTS postgis;` and creates `users` only — feature tables belong
to the phases that own them.

Add a `DrizzleModule` providing a typed `db` client, and `pnpm db:generate`,
`pnpm db:migrate`, `pnpm db:studio` scripts.

**Done when** `pnpm db:migrate` applies cleanly against the Compose database and a
repository integration test using Testcontainers inserts and reads a user.

### 8. `apps/mobile` — Expo skeleton

`create-expo-app` with the TypeScript + expo-router template, then:

- `app.config.ts` (TypeScript, not `app.json`) reading `EXPO_PUBLIC_API_BASE_URL`, with
  bundle ids `app.velocarte.dev` / `.staging` / `.prod` per EAS profile.
- `expo-router` with a root layout, a placeholder tabbed shell (Plan / Rides / Settings),
  and a typed-routes setup.
- Theme tokens in `src/theme/` — colours, spacing, type scale, light and dark. Dark mode
  is not optional: it is the mode people ride in at dusk.
- `src/lib/api/client.ts`: a typed fetch wrapper parsing responses with `@velo/shared`
  schemas and mapping `problem+json` to a `ApiError` class. No endpoints yet, just the
  transport, retry and error-mapping layer.
- TanStack Query provider, Zustand store scaffold, and the i18n bootstrap from task 9.
- `eas.json` with `development`, `preview` and `production` profiles.

**Done when** `pnpm --filter mobile start` runs, the app opens in a dev client on a real
device or simulator, tabs navigate, and dark mode follows the system setting.

### 9. Internationalisation infrastructure

**Set up in Phase 0 so no phase ever writes a hardcoded string.** Retrofitting i18n across
five phases of screens is the expensive version of this work; a lint rule now makes it
impossible. See [../I18N.md](../I18N.md) for the full strategy.

- `i18next` + `react-i18next` in `apps/mobile/src/lib/i18n/`, with locale detection from
  `expo-localization` and a Settings override that persists to MMKV.
- Locale files for **`en` (source), `fr`, `de`**, namespaced by feature (`common`,
  `planning`, `navigation`, `rides`, `offline`, `account`, `errors`, `units`). Create the
  files now, empty but present, so later phases only add keys.
- ICU message format for plurals and interpolation. A lint rule bans string concatenation
  for user-facing sentences — word order differs across our three languages.
- `units.ts` formatters over `Intl`: `formatDistance`, `formatSpeed`, `formatElevation`,
  `formatDuration`, each taking **both** `locale` and `units`, because they are independent
  axes (a British rider in France wants miles and a French UI).
- **Enforcement, all three in CI:** `i18next/no-literal-string` on JSX text and user-facing
  props; a key-parity test asserting `fr` and `de` have exactly `en`'s key set; and a
  dev-only pseudo-locale (`en-XA`) that accents and lengthens strings by 35% so untranslated
  text and tight layouts surface during development rather than in German.
- Missing keys throw in development and fall back to English in production.
- Use logical layout properties (`start`/`end`) everywhere; add an RTL smoke test. No RTL
  locale ships in v1, but this costs nothing now and avoids a layout audit later.

**Done when** the three locale sets exist, a hardcoded JSX string fails lint, the key-parity
test fails on a deliberately removed key, and the pseudo-locale renders.

### 10. Local stack

`infra/docker-compose.yml` with `postgres` (postgis/postgis:16-3.4, healthcheck,
named volume) and `api`. A `graphhopper` service is added in Phase 1 — leave a commented
placeholder block so its shape is already agreed.

`.env.example` documents every variable with a comment and a safe default. `.env` is
gitignored; the API's zod env schema and this file must list the same keys, and a test
asserts that.

**Done when** `pnpm dev:stack` brings up a healthy database and API from a clean machine.

### 11. CI

`.github/workflows/ci.yml`, triggered on push and PR:

1. `setup-node` 22 + pnpm with a lockfile-keyed cache
2. `pnpm install --frozen-lockfile`
3. `pnpm lint`, `pnpm typecheck`
4. `pnpm test` with a Postgres/PostGIS service container
5. `pnpm --filter mobile exec expo-doctor` — catches native/SDK version drift early
6. Upload coverage

Fail the build on any step. Add a `concurrency` group so pushes cancel stale runs.

**Done when** CI is green on the phase PR and a deliberately broken lint rule turns it red.

### 12. Agent-facing documentation

- `CLAUDE.md`: how to run the stack, the coordinate-order rule, the units rule, where
  types live, the "no fetch outside `src/lib/api`" rule, commit conventions, and a
  pointer to `docs/plans/`.
- `CONTRIBUTING.md`: branch naming, the one-phase-one-PR rule, how to run a single test.
- `.claude/settings.json` with a SessionStart hook that runs `pnpm install` and starts the
  database, so a web-based agent lands in a working environment.

**Done when** a fresh agent following `CLAUDE.md` alone can boot the stack and run tests.

## Interfaces published by this phase

- `@velo/shared` — every type and zod schema in API-CONTRACT §1–2.
- `@velo/geo` — `LonLat` and the geometry primitives listed in task 5.
- `GET /v1/health`.
- `pnpm verify` as the universal green check.
- `apps/mobile/src/lib/i18n` — `t()`, the three locale sets, and the unit/locale formatters
  every later phase must use.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | `packages/geo` maths, `packages/shared` schema round-trips | Vitest |
| Integration | API boots, health responds, migration applies | Vitest + Testcontainers |
| Static | lint, typecheck, `expo-doctor` | CI |
| Smoke | Mobile app opens in a dev client | Manual, recorded in the PR |

## Acceptance criteria

- [ ] `pnpm install && pnpm verify` passes from a clean clone with no manual steps.
- [ ] `pnpm dev:stack` yields a healthy database and an API answering `/v1/health`.
- [ ] Mobile app boots in a dev client, tabs navigate, dark mode works.
- [ ] `packages/geo` is at 100% line coverage; `packages/shared` covers every exported schema.
- [ ] Importing `apps/api` from `apps/mobile` is a lint error; so is `fetch(` outside `src/lib/api/`.
- [ ] `.env.example` and the API env schema list identical keys, asserted by a test.
- [ ] A hardcoded user-facing string in JSX fails lint.
- [ ] `en`, `fr` and `de` locale sets exist and pass the key-parity test; removing a key fails CI.
- [ ] The pseudo-locale renders and visibly marks untranslated strings.
- [ ] `formatDistance`/`formatSpeed`/`formatDuration` handle locale and units independently.
- [ ] CI green; a deliberate lint break turns it red.
- [ ] Every dependency is pinned to an exact version.

## Risks

| Risk | Mitigation |
| --- | --- |
| Expo SDK 57 native module incompatibility surfaces late | `expo-doctor` in CI from day one; pin exact versions; build a dev client in this phase, not in Phase 3 |
| Monorepo + Metro resolution pain with workspace packages | Configure `metro.config.js` for workspace symlinks in this phase and prove it by importing `@velo/geo` from a screen |
| Over-scaffolding — building abstractions no feature needs yet | Only build what a named downstream task requires; if no plan references it, do not create it |

## Exit criteria

Phases 1, 2 and 3 can start immediately and in parallel. The shared types are frozen
enough that Phase 3 can build screens against them before Phase 2's endpoints exist.
