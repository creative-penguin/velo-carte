# ADR 0005 — Photon for geocoding, proxied through our API

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 2, 4, 10

## Context

The app needs as-you-type destination search: fast, typo-tolerant, location-biased, and
returning results useful to a cyclist (villages, POIs, station squares — not just
postal addresses).

## Decision

Use **Photon** (Elasticsearch/OpenSearch over Nominatim data, Apache 2.0), self-hosted
before public launch, with Nominatim as a strict-rate-limited fallback. The mobile app
never calls a geocoder directly; it calls `GET /v1/geocode/search` on our API, which
proxies, biases, normalises and caches.

## Consequences

- Autocomplete is what Photon is built for: prefix matching and typo tolerance out of the
  box, which Nominatim does poorly.
- Proxying gives us one place for caching (24 h), rate limiting, result normalisation to
  our `kind` taxonomy, and provider substitution without an app release.
- Self-hosting Photon costs an OpenSearch node and a periodic index rebuild. Until Phase
  10 we use the public komoot instance for development only, with a low request ceiling
  enforced by our own proxy.
- The public Nominatim instance is a last-resort fallback bound to its 1 req/s policy with
  a proper `User-Agent`; it must never carry normal traffic.
- Cached and normalised results mean search feels instant on repeat queries even offline
  in the same session.

## Alternatives rejected

- **Nominatim as primary.** Poor autocomplete behaviour and a usage policy that forbids
  the request pattern an as-you-type field produces.
- **Pelias.** More capable and more configurable, but a heavier multi-service deployment
  than a two-person-scale project should take on for v1.
- **A commercial geocoder.** Fastest to integrate, but reintroduces a key, a bill, and
  terms that often forbid caching or displaying results on a non-vendor map.
