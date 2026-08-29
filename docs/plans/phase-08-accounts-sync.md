# Phase 8 — Accounts, sync & settings

**Estimate:** 6–8 days · **Depends on:** Phase 2 (parallel with 4–7) · **Branch:** `phase-08-accounts-sync`

## Goal

Optional accounts that sync saved routes, rides and preferences across devices — with a
first-run experience that never demands a sign-up. The app must be fully usable
anonymously; signing in is an upgrade, not a toll gate. This phase also replaces Phase 2's
stub auth guard with real JWT verification.

## Entry criteria

- Phase 2 merged with the stub guard and the `users` table in place.
- Phases 4 and 6 merged, or far enough along that saved routes and rides exist to sync.

## Deliverables

```
apps/api/src/modules/auth/
├── auth.controller.ts  auth.service.ts  otp.service.ts
├── strategies/ jwt.strategy.ts  apple.strategy.ts  google.strategy.ts
├── token.service.ts    # rotation + reuse detection
└── guards/ jwt-auth.guard.ts  optional-auth.guard.ts
apps/api/src/modules/users/  users.controller.ts  users.service.ts  deletion.service.ts
apps/api/src/db/schema/  refresh-tokens.ts  otp-codes.ts
apps/mobile/src/features/account/
├── screens/     SignInScreen.tsx  VerifyCodeScreen.tsx  ProfileScreen.tsx
│                SettingsScreen.tsx  DeleteAccountScreen.tsx
├── auth/        authStore.ts  tokenStorage.ts  authInterceptor.ts
└── sync/        syncEngine.ts  conflictResolver.ts
```

## Tasks

### 1. Auth backend

Three sign-in methods, no passwords — a cycling app does not need to be in the password
business:

- **Email OTP.** 6-digit code, 10-minute expiry, max 5 attempts, rate-limited per email and
  per IP. Codes are hashed at rest. Sent via a transactional provider (Resend/Postmark)
  through an interface so the provider is swappable and tests use a fake.
- **Sign in with Apple.** Verify the identity token against Apple's JWKS. **Required by App
  Store review** whenever any third-party sign-in is offered, so it is not optional.
- **Google Sign-In.** Verify the ID token against Google's JWKS.

Account linking by verified email: signing in with Apple using an email that already has an
OTP account links to it rather than creating a duplicate. Handle Apple's private relay
addresses as distinct identities — they cannot be matched to a real email, and treating them
otherwise creates account-takeover risk.

**Done when** all three flows are e2e tested, OTP rate limiting is proven, and linking
behaves correctly including the private-relay case.

### 2. Tokens

Access tokens: JWT, 15 min, `sub`/`iat`/`exp`/`jti`, RS256 with a rotatable key pair.
Refresh tokens: opaque, 60 days, stored hashed, **rotated on every use with reuse
detection** — a refresh token presented twice means it leaked, so revoke the entire family
and force re-authentication.

`token.service.ts` owns issue, rotate, revoke and revoke-family. Store a device label and
last-used timestamp so a user can see and revoke sessions.

Replace the Phase 2 stub guard with `JwtAuthGuard`. Add `OptionalAuthGuard` for endpoints
that behave differently when authenticated. Assert at startup that the debug user header is
impossible in production.

**Done when** rotation, reuse detection and family revocation are unit and e2e tested, and
the stub guard is gone from the codebase.

### 3. Account endpoints

`GET/PATCH /v1/me` per contract. `DELETE /v1/me` implements a two-stage deletion that both
app stores now require and that protects against accidents: soft-delete immediately (sign
out everywhere, hide all data), hard-delete after 30 days via a scheduled job, with a
restore window and a confirmation email at both ends. Deletion must be reachable **in the
app**, not only on a website.

**Done when** deletion soft-deletes immediately, the scheduled job hard-deletes on time,
restore works inside the window, and cascade removes every row across all tables.

### 4. Mobile auth

`authStore.ts` (Zustand) holds `{ status, user, tokens }` with statuses
`anonymous | authenticating | authenticated | refreshing`. Tokens go in `expo-secure-store`,
never in MMKV or AsyncStorage.

`authInterceptor.ts` in the Phase 0 API client: attach the access token, refresh on 401
**once**, and queue concurrent requests during a refresh so a screen firing five requests
does not trigger five refreshes and burn the rotation chain. On refresh failure, sign out
cleanly and preserve local data.

Screens: `SignInScreen` (Apple/Google buttons plus email), `VerifyCodeScreen` (6-digit input
with paste-from-SMS/clipboard support, resend with cooldown), `ProfileScreen`.

**Done when** all three sign-in methods work on both platforms, concurrent-401 refresh is
tested, and sign-out preserves local rides and routes.

### 5. Anonymous-first behaviour

The rule: **every feature works signed out.** Saved routes and rides live locally; sync is
what an account adds. Sign-in prompts appear only at moments where the value is obvious —
after saving a third route, on the settings screen, and when a rider taps an explicitly
sync-related action — never as a modal on launch, and always dismissible.

On sign-in, migrate all local data to the account by uploading the backlog (Phase 6's
`syncQueue`, plus saved routes). Handle the case where the account already has data: merge,
never overwrite. Losing a rider's local rides because they signed in on a second device is
unforgivable and entirely avoidable.

**Done when** the app is fully functional signed out, sign-in migrates local data without
loss, and merge-with-existing-data is tested.

### 6. Sync engine

`syncEngine.ts` synchronises saved routes, rides and preferences:

- Trigger on foreground, network recovery, and after any local mutation (debounced 5 s).
- Delta sync using `updatedAtMs` cursors; a full reconcile on first sign-in.
- Conflicts: last-write-wins on scalar fields using server time, but **rides are never
  overwritten** — the device that recorded a track is authoritative for it. `conflictResolver.ts`
  encodes these rules in one place with tests, rather than scattering them through call sites.
- Tombstones for deletions so a delete on one device propagates rather than resurrecting.
- Sync status surfaced in settings: last sync, pending count, and any error.

**Done when** two-device tests converge for creates, updates and deletes, offline mutations
drain on reconnect, and no test can produce a lost ride.

### 7. Settings

`SettingsScreen` consolidating: units (metric/imperial), default routing preference, voice
guidance and volume, map style override, language, offline (links to Phase 7), account,
privacy and data, and a "Data sources & licences" screen carrying the ODbL attribution
required by [../DATA-SOURCES.md](../DATA-SOURCES.md) §4.

Preferences are local-first in MMKV and sync to `/v1/me` when authenticated, so changing
units offline works and reconciles later.

**Done when** every preference takes effect immediately, persists, and syncs across devices.

### 8. Privacy and security

- A privacy screen stating plainly what leaves the device: route requests (coordinates,
  not identity), synced rides (only when signed in), crash reports (opt-in). Phase 9 adds a
  test that asserts no other location egress exists.
- Data export: `GET /v1/me/export` returning all user data as JSON + GPX in a zip (GDPR
  portability, and a genuine user benefit).
- Security: bcrypt/argon2 for OTP hashes, constant-time comparison, no PII in logs, tokens
  never logged, and a check that secure storage is actually available (some rooted devices
  fail silently — fall back to a clear error, not to insecure storage).

**Done when** the privacy screen is accurate, export produces a complete archive, and a
security review of the auth module passes.

## Interfaces published by this phase

- `/v1/auth/*`, `/v1/me`, `/v1/me/export` — completing API-CONTRACT §2.
- `JwtAuthGuard` / `OptionalAuthGuard` replacing the stub.
- `authStore`, `syncEngine` — consumed across the mobile app.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | Token rotation, reuse detection, conflict resolution, OTP validation | Vitest / Jest |
| Integration | Auth endpoints, deletion cascade, scheduled hard-delete | Testcontainers |
| E2E | Each sign-in method; sign-out preserves local data | Maestro + test accounts |
| Sync | Two simulated devices: create/update/delete convergence, offline drain | Integration harness |
| Security | Reuse detection, rate limits, no PII in logs, cross-user isolation | Targeted suite |

## Acceptance criteria

- [ ] Every feature in the app works fully signed out.
- [ ] Email OTP, Apple and Google sign-in all work on both platforms.
- [ ] Sign in with Apple is offered wherever third-party sign-in is (App Store requirement).
- [ ] Refresh rotation with reuse detection revokes the token family — tested.
- [ ] Concurrent 401s trigger exactly one refresh.
- [ ] Sign-in migrates local data with zero loss, including merge with existing account data.
- [ ] Two-device sync converges for creates, updates and deletes; no test loses a ride.
- [ ] Account deletion is reachable in-app, soft-deletes immediately, hard-deletes at 30 days.
- [ ] Data export produces a complete JSON + GPX archive.
- [ ] Tokens live only in SecureStore; no token or PII appears in any log.
- [ ] The debug auth header cannot be enabled in production — asserted at startup.

## Risks

| Risk | Mitigation |
| --- | --- |
| **Sign-in loses local rides** | Migrate-then-confirm; never delete local data until the server acknowledges; explicit no-loss test |
| Apple review rejects for missing Sign in with Apple or in-app deletion | Both are acceptance criteria here, not Phase 10 discoveries |
| Sync conflicts corrupt ride data | Rides are device-authoritative and never overwritten; all rules in one tested module |
| Token refresh storms on app foreground | Single-flight refresh with a request queue; tested explicitly |
| Apple private relay creates duplicate accounts | Treat relay addresses as distinct identities; document the linking rule in the UI |

## Exit criteria

M5 is reached: the app is feature complete. Phase 9 hardens it; Phase 10 ships it.
