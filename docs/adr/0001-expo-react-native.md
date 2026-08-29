# ADR 0001 — Expo (SDK 57) with a custom dev client

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 0, 3, 10

## Context

The brief specifies React Native with Expo. The open question is *which* Expo workflow,
because the app needs three things Expo Go cannot provide: MapLibre's native renderer,
background location, and a foreground service on Android.

## Decision

Use Expo SDK 57 (React Native 0.86, New Architecture enabled) with **continuous native
generation** — no checked-in `ios/` or `android/` directories — and a **custom dev
client** built with EAS Build. Native configuration is expressed as config plugins in
`app.config.ts`. Ship via EAS Build/Submit, with EAS Update for JS-only fixes.

## Consequences

- Expo Go is never a supported way to run this app. Onboarding docs must say so on line
  one, because "it doesn't work in Expo Go" will otherwise be reported as a bug weekly.
- A native dependency change requires a new dev client build, not just a reload.
- `ios/` and `android/` stay out of git; anything native goes through a config plugin, and
  a plugin is written for it if none exists.
- EAS Update lets us ship JS fixes in hours; native and permission changes still need a
  store release, so the update channel is not a substitute for release discipline.
- Pin exact versions of `expo`, `react-native` and every native module. `expo-doctor`
  runs in CI. Upgrade SDKs only between milestones, never mid-phase.

## Alternatives rejected

- **Bare React Native.** More native control, but we would be hand-maintaining two native
  projects and rebuilding EAS's release pipeline for no benefit this app needs.
- **Expo Go only.** Impossible: the map and background location are native.
