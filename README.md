# Vélo Carte

A cross-platform mobile navigation app for cyclists. It routes riders along
**véloroutes, voies vertes, greenways, bike paths and bike lanes** in preference to
general traffic roads, using open data (OpenStreetMap) and open-source routing.

- **Mobile:** React Native + Expo (SDK 57), MapLibre GL Native, expo-router
- **Routing:** self-hosted GraphHopper with cycling-specific custom models
- **Backend:** NestJS (BFF/API) + PostgreSQL/PostGIS
- **Data:** OpenStreetMap (ODbL), SRTM elevation, Photon/Nominatim geocoding
- **Languages:** English (default), French, German

## Status

**Phase 0 (Foundations & monorepo scaffold) complete.** `pnpm install && pnpm verify` runs
clean from this commit: a pnpm workspace with `apps/api` (NestJS, answering `GET /v1/health`),
`apps/mobile` (Expo + expo-router, with i18n infrastructure for `en`/`fr`/`de`),
`packages/shared` (the API contract as zod schemas) and `packages/geo` (coordinate/geometry
helpers, 100% covered), plus CI, Docker Compose for local dev, and the lint rules that keep
later phases honest (no `apps/mobile` ↔ `apps/api` imports, no `fetch()` outside the API
client, no hardcoded UI strings). See
[docs/plans/phase-00-foundations.md](docs/plans/phase-00-foundations.md) for exactly what
shipped and its `## Deviations` section for what changed from the plan and what's still
unverified (the mobile app hasn't run in a device or simulator yet).

Phases 1–10 are still the **execution plans** below, ready for an agent or contributor to
pick up.

## Start here

| Document                                     | Purpose                                                      |
| -------------------------------------------- | ------------------------------------------------------------ |
| [docs/ACTION-PLAN.md](docs/ACTION-PLAN.md)   | Product scope, phase map, milestones, risks                  |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, repo layout, tech decisions                   |
| [docs/API-CONTRACT.md](docs/API-CONTRACT.md) | Canonical HTTP + type contract between app and API           |
| [docs/DATA-SOURCES.md](docs/DATA-SOURCES.md) | OSM cycling tags, networks, licensing, attribution           |
| [docs/I18N.md](docs/I18N.md)                 | Localisation strategy: en/fr/de, enforcement, voice language |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)     | Hosting: staged single-box → AWS, sizing and costs           |
| [docs/plans/README.md](docs/plans/README.md) | Index of the 11 phase execution plans                        |
| [docs/adr/](docs/adr/)                       | Architecture decision records                                |

## How the plans are meant to be used

Each file in `docs/plans/` is a self-contained execution plan for one phase: entry
criteria, a numbered task list with file paths and done-conditions, the interfaces it
must honour, a test plan, and exit criteria. An agent picks up a phase, reads the
plan plus the three reference docs above, and implements it without needing to
re-derive design decisions.
