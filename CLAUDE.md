# CLAUDE.md

Guidance for an agent (or a person) working in this repository. Read this first; it links
to everything else.

## What this is

Vélo Carte: a cross-platform mobile navigation app for cyclists. See
[docs/ACTION-PLAN.md](docs/ACTION-PLAN.md) for product scope and the phase map, and
[docs/plans/](docs/plans/) for the per-phase execution plan you should be working from.

## Running the stack

```bash
pnpm install                # once, and after any dependency change
pnpm dev:stack               # docker compose: postgres + api on :3000
pnpm --filter api dev        # api only, against whatever DATABASE_URL points at
pnpm --filter mobile start   # expo dev server (needs a dev client, not Expo Go)
pnpm verify                  # lint && typecheck && test — the one command CI runs
```

Copy `.env.example` to `.env` before running anything that touches the database. The keys
in `.env.example` and `apps/api/src/config/env.schema.ts` must match exactly — a test
enforces it, so add to both when you add a config value.

## Non-negotiable rules

- **Coordinate order is `[longitude, latitude]`, always.** This is GeoJSON order and the
  order every wire format and internal geometry in this codebase uses. The only place
  `lat, lon` appears is in query strings that mirror an upstream API, converted at the
  boundary. Use `@velo/geo`'s branded `LonLat` type and its `lonLat()`/`fromLatLon()`
  constructors instead of a raw tuple — mixing up the order is the single most common bug
  in this domain and the type system is set up to catch it.
- **Units are SI internally: metres, seconds, m/s.** Imperial is a presentation concern
  applied at the last moment in the app, via `apps/mobile/src/lib/i18n/units.ts`. Field
  names carry the unit (`distanceM`, `durationS`, `avgSpeedMps`) — don't add a field
  without one.
- **Types live in `packages/shared`.** Every request/response shape crossing the
  `apps/mobile` <-> `apps/api` boundary is a zod schema there, with the TypeScript type
  inferred from it. If [docs/API-CONTRACT.md](docs/API-CONTRACT.md) and the code disagree,
  that's a bug — fix both in the same PR.
- **No `fetch()` outside `apps/mobile/src/lib/api/`.** Every network call goes through the
  typed client in that directory so auth, retries and error mapping live in exactly one
  place. This is lint-enforced.
- **`apps/mobile` and `apps/api` never import from each other.** They communicate only
  through `@velo/shared`. Also lint-enforced.
- **No hardcoded user-facing strings in the mobile app.** Every string goes through
  `react-i18next`'s `t()`, added to all three locale files (`en`, `fr`, `de`) in the same
  change. See [docs/I18N.md](docs/I18N.md). Lint-enforced; a key missing from `fr` or `de`
  fails CI's key-parity test.
- **No secret in the mobile bundle.** Anything needing a key goes through the API.

## Commit conventions

Conventional-commits-style subject lines (`feat:`, `fix:`, `docs:`, `chore:`, `test:`,
`refactor:`), imperative mood, no trailing period. Keep one phase's work in one PR — see
[CONTRIBUTING.md](CONTRIBUTING.md).

## Where things live

| What                                                       | Where                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| Shared types + zod schemas                                 | `packages/shared/src/`                                       |
| Geometry helpers (`LonLat`, distance, polyline, elevation) | `packages/geo/src/`                                          |
| API modules                                                | `apps/api/src/<domain>/` (mirrors `docs/ARCHITECTURE.md` §2) |
| Mobile screens                                             | `apps/mobile/app/` (expo-router file-based routing)          |
| Mobile feature code                                        | `apps/mobile/src/features/<feature>/`                        |
| Mobile API client                                          | `apps/mobile/src/lib/api/`                                   |
| i18n                                                       | `apps/mobile/src/lib/i18n/`                                  |
| Local infra                                                | `infra/docker-compose.yml`, `infra/*.Dockerfile`             |
| Phase execution plans                                      | `docs/plans/phase-NN-*.md`                                   |

## Testing

- `packages/*` and `apps/api`: Vitest. `pnpm --filter <pkg> test`.
- `apps/mobile`: Jest via `jest-expo`. `pnpm --filter mobile test`.
- `apps/api` has a Testcontainers-backed repository integration suite
  (`**/*.integration.test.ts`), run separately via `pnpm --filter api test:integration`
  since it needs a Docker socket and is slower than the default suite.
