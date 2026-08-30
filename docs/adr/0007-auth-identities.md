# ADR 0007 — Multi-identity accounts with linkable sign-in methods

**Status:** Accepted · **Date:** 2026-08 · **Phases:** 2, 8

## Context

Accounts are optional in Vélo Carte, but when a rider does create one they must be able to
sign in with Google, with Apple, or with an email and password — and to add or change
methods later. A rider who signed up with Google before buying an iPhone should be able to
add Sign in with Apple to the *same* account, not create a second one with a duplicate ride
history. The reverse must work too: a rider who registered with a password should be able to
attach a social provider and stop typing a password.

The naive schema — provider and provider id as columns on `users` — cannot express this, and
retrofitting it later means migrating live accounts, which is exactly the migration nobody
wants to write.

## Decision

Model **identities separately from users** from the first migration:

```
users             id, email (primary contact), display_name, units, locale,
                  default_preference, created_at, deleted_at

auth_identities   id, user_id → users(id) ON DELETE CASCADE,
                  kind            'password' | 'apple' | 'google',
                  provider_subject text NULL,     -- OAuth 'sub'; NULL for password
                  password_hash    text NULL,     -- argon2id; NULL for OAuth
                  email            citext NULL,   -- as asserted by this identity
                  email_verified   boolean NOT NULL DEFAULT false,
                  is_private_relay boolean NOT NULL DEFAULT false,
                  created_at, last_used_at
                  UNIQUE (kind, provider_subject)
                  UNIQUE (user_id, kind)
```

A `User` is the account; an `Identity` is a way into it. Sign-in resolves an identity, then
loads its user. Every account keeps at least one identity.

## Linking rules

These are security decisions, not conveniences:

1. **Never auto-link on an email match alone.** If a Google sign-in asserts an email that
   already has a password account, the API returns `link_required` with a short-lived
   `linkChallenge`; the user must first authenticate with the existing method. Auto-linking
   is a standard account-takeover path — an attacker who can get a provider to assert a
   victim's email inherits the victim's account.
2. **Only ever trust a verified email.** Google and Apple both assert verification status;
   an unverified assertion is treated as no email at all for linking purposes.
3. **An identity belongs to exactly one account.** Attaching an identity already bound
   elsewhere fails with `identity-already-linked`. The API never silently moves an identity.
4. **Never orphan an account.** Unlinking the last identity is refused (`last-identity`).
   Removing a password requires another identity to exist, and vice versa.
5. **Apple private relay addresses are distinct identities.** They cannot be matched to a
   real mailbox, so they are never used as a linking key — only Apple's `sub` is.
6. **Adding a password to a social-only account** does not require a current password
   (there is none) but does require a live session and re-authentication if the session is
   older than 5 minutes.

## Consequences

- Sign in with Apple is available, which App Store review requires whenever any third-party
  sign-in is offered.
- Duplicate accounts from "I forgot which button I used last time" — the most common support
  burden in consumer apps — are largely designed out.
- Password handling is now ours: argon2id, a length-first policy (12+ characters, no
  composition rules, checked against a breached-password list via k-anonymity), reset tokens
  that are single-use, short-lived and hashed at rest, and rate limiting on every path.
- Email enumeration is avoided by returning `202` from register, forgot-password and
  resend-verification regardless of whether the address exists, and by making
  `invalid-credentials` indistinguishable between a wrong password and an unknown email.
- More surface to test. Phase 8 carries an explicit matrix over every
  (starting method × added method) pair rather than testing the happy path only.

## Alternatives rejected

- **Passwordless email OTP only** (the original plan). Simpler and avoids owning passwords,
  but it forces a round trip to an inbox on every new device, which is genuinely annoying
  mid-tour on hotel wifi, and several users simply expect a password. Rejected on the
  explicit product requirement to support both.
- **Provider columns on `users`.** Cheapest today, unmigratable tomorrow. The whole point of
  deciding this in Phase 2 is to avoid a data migration on live accounts.
- **A third-party identity provider (Auth0, Clerk, Supabase Auth).** Would remove most of
  this work and is a reasonable choice for many projects. Rejected here because it adds a
  per-user cost and an external dependency on the critical path of an app whose other
  services are all self-hosted, and because account deletion and data export — both
  regulatory obligations we must satisfy — become a two-system problem.
