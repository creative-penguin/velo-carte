# Phase 8 — Accounts, sync & settings

**Estimate:** 6–8 days · **Depends on:** Phase 2 (parallel with 4–7) · **Branch:** `phase-08-accounts-sync`

## Goal

Optional accounts that sync saved routes, rides and preferences across devices — with a
first-run experience that never demands a sign-up. Sign-in works by email and password or by
Google or Apple, and any account can gain or drop methods later in either direction. The app must be fully usable
anonymously; signing in is an upgrade, not a toll gate. This phase also replaces Phase 2's
stub auth guard with real JWT verification.

## Entry criteria

- Phase 2 merged with the stub guard, `users` and `auth_identities` tables in place.
- Phases 4 and 6 merged, or far enough along that saved routes and rides exist to sync.

## Deliverables

```
apps/api/src/modules/auth/
├── auth.controller.ts  auth.service.ts
├── password.service.ts      # argon2id, policy, breach check
├── identity.service.ts      # linking, unlinking, resolution rules
├── verification.service.ts  # email verify + password reset tokens
├── strategies/ jwt.strategy.ts  apple.strategy.ts  google.strategy.ts
├── token.service.ts         # rotation + reuse detection
└── guards/ jwt-auth.guard.ts  optional-auth.guard.ts
apps/api/src/modules/users/  users.controller.ts  users.service.ts  deletion.service.ts
apps/api/src/db/schema/  refresh-tokens.ts  verification-tokens.ts
apps/mobile/src/features/account/
├── screens/     SignInScreen.tsx  RegisterScreen.tsx  ForgotPasswordScreen.tsx
│                LinkIdentityScreen.tsx  ProfileScreen.tsx
│                SettingsScreen.tsx  DeleteAccountScreen.tsx
├── auth/        authStore.ts  tokenStorage.ts  authInterceptor.ts
└── sync/        syncEngine.ts  conflictResolver.ts
```

## Tasks

### 1. Auth backend — identities, not accounts

Sign-in methods are rows in `auth_identities` (created in Phase 2), all resolving to one
`User`. Read [../adr/0007-auth-identities.md](../adr/0007-auth-identities.md) before writing
any of this; the linking rules there are security decisions, not preferences.

**Email + password**
- argon2id hashing with tuned parameters; never bcrypt-by-default settings.
- Password policy is length-first: minimum 12 characters, no composition rules (they push
  users toward `Password1!`), checked against a breached-password list via the k-anonymity
  range API so no password or full hash leaves our infrastructure.
- Email verification required before password login succeeds (`email-not-verified`).
  Verification tokens are single-use, hashed at rest, 24 h expiry.
- Password reset: single-use tokens, 1 h expiry, hashed at rest, invalidated on use and on
  password change; **resetting a password revokes every refresh token** for the account.
- Enumeration resistance: `register`, `password/forgot` and `resend-verification` always
  return `202`; `invalid-credentials` is returned identically for an unknown email and a
  wrong password, with constant-time comparison and a matched artificial delay.
- Rate limits per email and per IP on every path, with exponential lockout on repeated
  failures.

**Social — Google and Apple**
- Verify the ID token against the provider's JWKS: signature, `iss`, `aud`, `exp`, and the
  `nonce` the client generated. Cache JWKS with respect to its TTL.
- **Sign in with Apple is mandatory** for App Store review wherever any third-party sign-in
  is offered, so it is not optional here.
- Apple private-relay addresses are stored with `is_private_relay = true` and are **never**
  used as a linking key — only Apple's `sub` identifies the identity.

**Sign-in resolution**
1. Look up the identity by `(kind, provider_subject)` or by password credential → sign in.
2. No identity, and the asserted email is **verified** and unknown → create a user and identity.
3. No identity, and the asserted email is **verified** and belongs to an existing account →
   return `link_required` with a short-lived `linkChallenge`. **Never link automatically.**
   An attacker who can make a provider assert a victim's email would otherwise inherit the
   victim's account.
4. Unverified provider email → treat as no email; create a separate account.

Email delivery goes through a provider interface (Resend/Postmark) so tests use a fake and
the provider is swappable.

**Done when** every path is e2e tested, rate limiting and enumeration resistance are proven,
and case 3 is tested to confirm no automatic link ever happens.

### 2. Identity linking — both directions

The requirement is bidirectional: a password account can gain social providers, and a
social-only account can gain a password. Implement `GET/POST/PATCH/DELETE /v1/me/identities*`
per [../API-CONTRACT.md](../API-CONTRACT.md).

- **Social → existing account.** `POST /v1/me/identities/oauth/:provider` with a valid
  session, or with the `linkChallenge` from a `link_required` response after the user has
  authenticated with an existing method.
- **Password → social-only account.** `POST /v1/me/identities/password`. No current password
  exists, so require a live session plus **re-authentication if the session is older than 5
  minutes** — otherwise a borrowed unlocked phone becomes a permanent account takeover.
- **Change password.** `PATCH` requires `currentPassword` and revokes all other sessions.
- **Unlink.** Refused with `last-identity` when it would leave the account with no way in.
- An identity already attached elsewhere fails with `identity-already-linked`; never move an
  identity silently between accounts.
- Every link, unlink and password change sends a notification email to all verified addresses
  on the account. That email is the user's only chance to notice a hostile link.

A `ProfileScreen` section lists linked methods with add and remove actions, showing which
one the current session used and disabling removal of the last one.

**Done when** the full matrix is tested: every (starting method × added method) pair, every
refusal, and the re-authentication requirement.

### 3. Tokens

Access tokens: JWT, 15 min, `sub`/`iat`/`exp`/`jti`, RS256 with a rotatable key pair.
Refresh tokens: opaque, 60 days, stored hashed, **rotated on every use with reuse
detection** — a refresh token presented twice means it leaked, so revoke the entire family
and force re-authentication.

`token.service.ts` owns issue, rotate, revoke and revoke-family. Store a device label and
last-used timestamp so a user can see and revoke sessions in Settings. Revoke every family
on password reset, password change and identity unlink.

Replace the Phase 2 stub guard with `JwtAuthGuard`; add `OptionalAuthGuard` for endpoints
that behave differently when authenticated. Assert at startup that the debug user header is
impossible in production.

**Done when** rotation, reuse detection and family revocation are unit and e2e tested, and
the stub guard is gone from the codebase.

### 4. Account endpoints

`GET/PATCH /v1/me` per contract. `DELETE /v1/me` implements a two-stage deletion that both
app stores now require and that protects against accidents: soft-delete immediately (sign
out everywhere, hide all data), hard-delete after 30 days via a scheduled job, with a
restore window and a confirmation email at both ends. Deletion must be reachable **in the
app**, not only on a website.

**Done when** deletion soft-deletes immediately, the scheduled job hard-deletes on time,
restore works inside the window, and cascade removes every row across all tables.

### 5. Mobile auth

`authStore.ts` (Zustand) holds `{ status, user, tokens }` with statuses
`anonymous | authenticating | authenticated | refreshing`. Tokens go in `expo-secure-store`,
never in MMKV or AsyncStorage.

`authInterceptor.ts` in the Phase 0 API client: attach the access token, refresh on 401
**once**, and queue concurrent requests during a refresh so a screen firing five requests
does not trigger five refreshes and burn the rotation chain. On refresh failure, sign out
cleanly and preserve local data.

Screens: `SignInScreen` (Apple and Google buttons above an email/password form — social
first, because it is the faster path), `RegisterScreen` with inline password-strength
feedback, `ForgotPasswordScreen`, and `LinkIdentityScreen` which handles the `link_required`
response by explaining plainly: *"This email already has an account. Sign in with your
password to connect Google to it."*

Use `expo-apple-authentication` and the Google sign-in module, generating and verifying a
`nonce` on every attempt. Handle password managers properly: correct `textContentType` and
`autoComplete` so iOS Keychain and Android Autofill offer to save and fill credentials.

**Done when** all sign-in methods work on both platforms, the `link_required` flow completes
end to end, concurrent-401 refresh is tested, and sign-out preserves local rides and routes.

### 6. Anonymous-first behaviour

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

### 7. Sync engine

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

### 8. Settings

`SettingsScreen` consolidating: units (metric/imperial), default routing preference, voice
guidance and volume, map style override, language, offline (links to Phase 7), account,
privacy and data, and a "Data sources & licences" screen carrying the ODbL attribution
required by [../DATA-SOURCES.md](../DATA-SOURCES.md) §4.

Preferences are local-first in MMKV and sync to `/v1/me` when authenticated, so changing
units offline works and reconciles later.

**Done when** every preference takes effect immediately, persists, and syncs across devices.

### 9. Privacy and security

- A privacy screen stating plainly what leaves the device: route requests (coordinates,
  not identity), synced rides (only when signed in), crash reports (opt-in). Phase 9 adds a
  test that asserts no other location egress exists.
- Data export: `GET /v1/me/export` returning all user data as JSON + GPX in a zip (GDPR
  portability, and a genuine user benefit).
- Security: argon2id for passwords, hashed single-use verification and reset tokens,
  constant-time comparison, no PII in logs, tokens and passwords never logged, and a check that secure storage is actually available (some rooted devices
  fail silently — fall back to a clear error, not to insecure storage).

**Done when** the privacy screen is accurate, export produces a complete archive, and a
security review of the auth module passes.

### 10. Localisation

Auth, settings, error and email strings in all three locales. Transactional emails
(verification, password reset, identity-change notifications) are sent in the user's stored
locale — a password reset email nobody can read is a support ticket and a security problem.
The locale preference syncs to `/v1/me`.

**Done when** every auth screen and every transactional email renders correctly in all three
locales.

## Interfaces published by this phase

- `/v1/auth/*`, `/v1/me`, `/v1/me/export` — completing API-CONTRACT §2.
- `JwtAuthGuard` / `OptionalAuthGuard` replacing the stub.
- `authStore`, `syncEngine` — consumed across the mobile app.

## Test plan

| Level | Scope | Tool |
| --- | --- | --- |
| Unit | Token rotation, reuse detection, conflict resolution, password policy, identity resolution | Vitest / Jest |
| Integration | Auth endpoints, deletion cascade, scheduled hard-delete | Testcontainers |
| E2E | Each sign-in method; every linking pair; sign-out preserves local data | Maestro + test accounts |
| Sync | Two simulated devices: create/update/delete convergence, offline drain | Integration harness |
| Security | Reuse detection, rate limits, enumeration resistance, auto-link refusal, no PII in logs, cross-user isolation | Targeted suite |

## Acceptance criteria

- [ ] Every feature in the app works fully signed out.
- [ ] Email/password, Apple and Google sign-in all work on both platforms.
- [ ] Sign in with Apple is offered wherever third-party sign-in is (App Store requirement).
- [ ] A password account can add Google and Apple; a social-only account can add a password.
- [ ] The full (starting method × added method) linking matrix is tested, including refusals.
- [ ] No automatic linking on an email match — proven by a test of the `link_required` path.
- [ ] Unlinking the last identity is refused; unlinking others notifies all verified addresses.
- [ ] Passwords are argon2id, length-first policy, checked against a breach list by k-anonymity.
- [ ] Register / forgot-password / resend always return 202; credentials errors are indistinguishable.
- [ ] Password reset and change revoke every refresh token family.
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
| **Auto-linking on email match enables account takeover** | Never auto-link; require authentication with an existing method plus a `linkChallenge`; trust only provider-verified emails |
| Owning passwords adds breach and support surface | argon2id, length-first policy, breach-list check, aggressive rate limits, notification emails on every credential change |
| A borrowed unlocked phone gets a password attached permanently | Re-authentication required to add a password when the session is older than 5 minutes |

## Exit criteria

M5 is reached: the app is feature complete. Phase 9 hardens it; Phase 10 ships it.
