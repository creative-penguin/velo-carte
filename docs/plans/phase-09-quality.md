# Phase 9 — Quality: testing, accessibility, i18n, performance

**Estimate:** 8–10 days · **Depends on:** Phases 4–8 · **Branch:** `phase-09-quality`

## Goal

Take a feature-complete app and make it shippable: an E2E suite covering the critical
journeys, accessibility that works with a screen reader and large type, five languages,
measured performance against the budgets in the action plan, and a crash-free
experience under adverse conditions.

This phase does not add features. If a gap is found that needs one, it goes to the v1.1
backlog unless it blocks release.

## Entry criteria

- Phases 4–8 merged; the app is feature complete on both platforms.
- CI green; unit and integration suites from each phase in place.

## Deliverables

```
apps/mobile/
├── e2e/                    # Maestro flows + fixtures
├── src/lib/i18n/           # locale files: en, fr, de  (nl next, post-launch)
└── src/lib/a11y/           # helpers, announcement utilities
apps/api/test/load/         # k6 scenarios
docs/quality/
├── performance-report.md   a11y-audit.md  test-strategy.md  device-matrix.md
└── privacy-egress-audit.md
```

## Tasks

### 1. Test strategy and coverage

Write `docs/quality/test-strategy.md` defining what is tested where, then close the gaps.
Coverage targets, chosen to put effort where bugs are expensive rather than to hit a
uniform number:

| Area | Target | Rationale |
| --- | --- | --- |
| `packages/geo` | 100% | Coordinate maths; every bug is silent and severe |
| `packages/shared` | 100% | Schemas are the contract |
| Navigation engine | ≥ 95% | Hardest to debug in the field |
| Ride stats & GPX | ≥ 95% | Data loss and interop |
| API modules | ≥ 85% | — |
| Mobile UI | ≥ 70% | Diminishing returns above this |

Add mutation testing (Stryker) to `packages/geo` and the navigation engine only — the two
places where a passing test that asserts nothing would be most dangerous.

**Done when** targets are met, enforced in CI, and mutation score ≥ 80% on both targeted areas.

### 2. E2E suite

Maestro flows for the critical journeys, run on both platforms in CI against a seeded
backend:

1. First launch → permissions → map renders
2. Search → plan → compare alternatives → save
3. Plan → navigate (mock location) → deviate → reroute → arrive
4. Record a ride → stop → save → view → export GPX
5. Import a GPX → navigate it
6. Download an offline region → airplane mode → plan a cached route → navigate
7. Sign in (email/password, then Google) → identity links → local data migrates → sign out → data survives
8. Change preferences → verify they take effect and sync

Each flow asserts outcomes rather than screenshots, so they survive visual redesign. Use
Maestro's mock location for navigation flows.

**Done when** all eight run green on both platforms in CI in under 20 minutes.

### 3. Accessibility

A navigation app used outdoors has an unusually strong accessibility case: large type, high
contrast and voice output help everyone on a bike in the sun, not only users who need them.

- **Screen readers.** Every interactive element has a label, role and state. VoiceOver and
  TalkBack pass on every screen. Map controls are reachable; the map itself gets a
  meaningful summary ("Map showing a 42 kilometre route from Nantes to Angers") rather than
  being an unlabelled black hole.
- **Announcements.** Navigation maneuvers announce through the accessibility API as well as
  TTS, so a screen-reader user gets them in their configured voice and rate.
- **Dynamic Type.** Every screen usable at the largest accessibility size. No fixed-height
  containers holding scalable text — audit them all.
- **Contrast.** ≥ 4.5:1 everywhere, ≥ 7:1 for navigation text; verify both themes.
- **Touch targets.** ≥ 48×48 dp; ≥ 60×60 dp for anything used while riding.
- **Reduce Motion.** Honour it: no camera fly-throughs or parallax when it is set.
- **Colour independence.** The infrastructure breakdown and elevation gradients must not rely
  on colour alone — add patterns and labels.

Run `eslint-plugin-react-native-a11y` in CI, an automated audit with Accessibility Scanner
and Accessibility Inspector, and a **manual pass with the screen reader on every screen**.
Record it in `docs/quality/a11y-audit.md`.

**Done when** both screen readers complete all eight E2E journeys, and the audit documents
zero critical and zero serious issues.

### 4. Internationalisation audit

The infrastructure and the three locales were built in Phase 0 and filled in by each phase
as it went (see [../I18N.md](../I18N.md)). This phase **audits and polishes** — it does not
retrofit. If it turns out to be retrofitting, that is a process failure worth recording under
`## Deviations`.

- **Completeness.** Key-parity test green for `en`, `fr`, `de`. Run the pseudo-locale sweep
  across every screen and every state — including error, empty and loading states, which are
  where untranslated strings survive longest because nobody looks at them.
- **Native review.** A native French and a native German cyclist review the routing
  preference names, maneuver strings and infrastructure vocabulary. *Véloroute*, *voie
  verte*, *piste cyclable*, *Radweg*, *Radfernweg* are terms of art; getting them wrong reads
  as amateurish to precisely our audience. Record the agreed terms in
  `docs/i18n-glossary.md`.
- **Layout at length.** German compounds routinely overflow layouts designed in English.
  Screenshot every screen in all three locales at the largest Dynamic Type size and fix
  clipping, truncation and wrapping.
- **TTS verification.** Confirm voice guidance selects its voice from the **instruction
  language**, not the UI language, and that French and German street names are pronounced
  intelligibly. Test the fallback chain when a voice is not installed, including the
  text-only degradation with a visible notice.
- **Instruction-language override.** Verify the Settings option to receive instructions in a
  language different from the UI, and that it reaches `options.locale` on the routing request.
- **Formatting.** Units and locale are independent axes: test metric/imperial × en/fr/de,
  plus dates, durations and the abbreviated ETA format that has to fit the navigation bar.
- **RTL smoke test** passes (no RTL locale ships in v1, but nothing may crash).

**Done when** all three locales are complete and natively reviewed, no layout breaks at the
longest translations, and TTS uses the instruction language.

### 5. Performance

Measure against the action plan's budgets on the device matrix, and record real numbers in
`docs/quality/performance-report.md`:

| Metric | Budget |
| --- | --- |
| Cold start to interactive map | ≤ 2.5 s (mid-range Android) |
| Map pan/zoom | ≥ 55 fps sustained |
| Route plan request → rendered | ≤ 2 s p95 end to end |
| Navigation battery drain | ≤ 12%/hour screen-on |
| Memory during navigation | ≤ 350 MB |
| Ride list scroll (100 rides) | ≥ 58 fps |
| App bundle | ≤ 60 MB Android, ≤ 80 MB iOS |
| API `/routes/plan` | p95 ≤ 1.2 s at 30 rps |

Optimise where budgets are missed: Hermes bytecode precompilation, `react-native-screens`
native stack, image and font subsetting, lazy-loading heavy screens, `FlashList` for long
lists, memoising expensive derived state, and reducing map re-renders. Add a CI bundle-size
check that fails on a > 5% regression.

Run k6 against the API for `/routes/plan` and `/geocode/search`, including a burst
scenario, and record the results.

**Done when** every budget is met or a documented, accepted exception exists, with numbers
in the report.

### 6. Device matrix and resilience

Test on a documented matrix (`docs/quality/device-matrix.md`): iPhone SE (small screen,
older CPU), a current iPhone, a Pixel 6a, a Samsung mid-range, and one aggressive-battery
OEM device (Xiaomi or OnePlus) — the last is where background navigation actually breaks.

Adverse conditions, each with defined behaviour:
- No network, flaky network, captive portal (a hotel wifi that intercepts requests must not
  look like a server error)
- Airplane mode mid-navigation
- Low storage, low battery, low-power mode
- Permission revoked mid-ride
- Time zone change mid-ride, DST boundary
- Backgrounded for hours, then resumed
- OS-level app kill and relaunch during navigation and during recording

**Done when** every scenario has defined, tested behaviour and none crashes or loses data.

### 7. Error handling and crash freedom

Audit every error path: no unhandled promise rejections, no raw server strings in the UI,
error boundaries at screen level with recovery, and offline states distinguished from
failure states everywhere. Wire Sentry (opt-in) with source maps and release tracking, and
scrub location data from breadcrumbs — a crash report must not become a location leak.

Target: crash-free sessions ≥ 99.5% across the beta.

**Done when** the audit is complete, Sentry reports symbolicated stacks, and a soak test of
the eight E2E journeys × 50 iterations produces zero crashes.

### 8. Privacy egress audit

Verify the privacy claim made in Phase 8 rather than asserting it. Proxy all app traffic
(mitmproxy) through the eight E2E journeys and record every request in
`docs/quality/privacy-egress-audit.md`. Assert: location coordinates appear **only** in
route/match requests and in explicit ride syncs; no analytics call carries coordinates; no
third-party endpoint is contacted outside our API and tile CDN.

Add an automated network-allowlist test to CI so a future dependency cannot quietly add an
endpoint.

**Done when** the audit is complete, clean, and the CI allowlist test passes.

### 9. Security review

Run `/security-review` over the codebase, plus: dependency audit with no high or critical
vulnerabilities, secret scanning in CI, API authorisation tests for every authenticated
endpoint (cross-user access returns 404), rate limits verified under load, input validation
fuzzing for GPX and route requests, and certificate pinning considered (documented decision
either way — pinning breaks EAS Update rollouts if done carelessly).

**Done when** findings are fixed or explicitly accepted with rationale, and CI enforces the
dependency and secret checks.

## Test plan

This phase *is* the test plan. Its own verification is that the suites run green in CI on
both platforms and the four quality reports are committed with real measured numbers — not
estimates, not "should be fine".

## Acceptance criteria

- [ ] Coverage targets met per area; mutation score ≥ 80% on `geo` and the navigation engine.
- [ ] Eight E2E journeys green on both platforms in CI, under 20 minutes.
- [ ] VoiceOver and TalkBack complete all eight journeys; zero critical/serious a11y issues.
- [ ] `en`, `fr`, `de` complete and natively reviewed; no literal strings; layouts hold at longest translations.
- [ ] TTS uses the instruction language, not the UI language; fallback chain tested.
- [ ] Every performance budget met or exception documented, with measured numbers.
- [ ] Device matrix tested; every adverse scenario has defined, tested behaviour.
- [ ] Zero crashes across the soak test; Sentry symbolication working.
- [ ] Privacy egress audit clean; CI network allowlist test passes.
- [ ] Security review findings resolved or accepted with rationale.
- [ ] Four quality reports committed under `docs/quality/`.

## Risks

| Risk | Mitigation |
| --- | --- |
| Performance budgets are missed late, forcing architectural change | Measure in Phases 3–6 as they are built, not for the first time here |
| E2E suite is flaky and gets ignored | Assert outcomes not screenshots; quarantine and fix flakes immediately; a flaky suite is worse than none |
| A11y retrofit is expensive on the map screens | Phase 3's primitives were built accessible; the debt here should be small — if it is not, that is a finding worth recording |
| Translation quality for cycling terms | Native-speaker review of preference and maneuver strings is an acceptance criterion; machine translation of "voie verte" or "Radfernweg" reads wrong to the people who use those words |
| Quality phase absorbs unlimited time | Timebox to 10 days; anything not blocking release goes to the v1.1 backlog |

## Exit criteria

M6 preconditions met. Phase 10 builds, signs, submits and operates a product that is already
known to be correct, accessible, translated and fast.
