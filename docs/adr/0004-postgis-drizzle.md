# ADR 0004 — PostgreSQL + PostGIS with Drizzle ORM

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 2, 6, 8

## Context

The brief specifies PostgreSQL. We store saved routes and recorded rides, both of which
are linestrings, and we want spatial queries ("saved routes near me", bbox filters)
without shipping geometry parsing into application code.

## Decision

PostgreSQL 16 with the PostGIS 3 extension. Access via **Drizzle ORM** with drizzle-kit
migrations. Geometry columns are `geometry(LineString, 4326)` with GiST indexes.

## Consequences

- Drizzle's pg core has a native `geometry` column type, so linestrings are typed in
  TypeScript rather than cast through raw SQL at every call site.
- Drizzle migrations are plain SQL files, so the PostGIS extension, GiST indexes and any
  spatial function live in version control next to the schema.
- Drizzle's query builder is SQL-shaped, which keeps spatial predicates
  (`ST_DWithin`, `ST_Intersects`) readable instead of hidden behind an ORM abstraction
  that does not model them.
- Ride tracks can be large. Store the full track as a geometry, plus a
  `ST_SimplifyPreserveTopology` preview column for list rendering, so listing rides never
  pulls megabytes of coordinates.
- Timestamps per track point do not fit a plain LineString; store them in a parallel
  `bigint[]` column with a check constraint that its length equals `ST_NPoints(track)`.

## Alternatives rejected

- **Prisma.** The best DX of the three, but PostGIS geometry is an `Unsupported` type;
  every spatial read and write becomes `$queryRaw` and the type safety we chose the ORM
  for evaporates exactly where the domain is hardest.
- **TypeORM.** Has PostGIS column support and NestJS integration, but its migration story
  and maintenance trajectory are weaker, and its entity model fights the SQL we want to write.
- **No ORM (pg + SQL).** Viable and tempting, but loses compile-time coupling between the
  schema and the shared types, which is the main defence against drift in a monorepo.
