# Authentication Security Review

**Task:** SEC-AUTH-01  
**Scope:** Read-only review of local registration/sign-in server actions, Supabase SSR cookie handling, authentication UI, and existing tests.  
**Date:** 2026-11-28  
**Status:** Initial review plus follow-up validation; no live Supabase project was available.

## Summary

No P0/P1 blocking vulnerability was found. Follow-up work added the worker status destination, password recovery, email-confirmation/reset callbacks, and a Next.js proxy using Supabase `getClaims()` for cookie refresh. Registration still has no app-level throttle; local Supabase config has an IP-based provider limit, but no hosted project has been configured or checked. There are no attendance/admin commands, so worker/admin authorization for those operations cannot yet be validated.

## Findings

### P2 — Registration action has no application-level rate limit

**Evidence:** [`src/app/actions/auth.ts`](../../src/app/actions/auth.ts#L19) accepts public form submissions and calls `registerWithSupabase` without an app-level throttle. The helper calls Supabase `auth.signUp` directly in [`src/lib/supabase/auth.ts`](../../src/lib/supabase/auth.ts#L103). Local `supabase/config.jsonc` sets Supabase Auth's shared sign-up/sign-in IP limit to 30 requests per 5 minutes, but this configuration has not been applied to a hosted project and is not an account-based throttle. The product security requirements call for rate limiting.

**Impact:** Automated requests can consume signup/email capacity and create registration noise. Supabase Auth may enforce provider-level limits, but the local project contains no deployed project settings to establish that those limits meet the product requirement.

**Narrow fix:** Before enabling registration in production, verify a suitable per-IP Auth/WAF limit in the hosted project and document how it is kept in sync with local config. If a stricter per-account/action throttle is required, add it at the action boundary. Ensure throttling does not reveal account existence.

### Resolved — Successful sign-in now reaches the worker status page

**Evidence:** [`src/app/actions/auth.ts`](../../src/app/actions/auth.ts#L46) returns only `{ success: true, message }` after `signInWithPassword`. [`src/app/(auth)/auth-form.tsx`](../../src/app/(auth)/auth-form.tsx#L37) navigates only when `redirectTo` is present, but no current action returns it; otherwise lines 41–49 show a success message and leave the user on the login screen. The product flow requires returning to a safe intended destination or Attendance home.

**Resolution:** The sign-in Server Action now returns a fixed `/worker` destination. That page verifies session claims and reads only the linked worker row through RLS, then displays lifecycle status. Attendance capture is not implemented yet.

**Narrow fix:** Once the protected worker landing route exists, return a fixed internal destination or validate an allowlisted relative return path server-side. Do not pass an arbitrary URL through `router.push`.

### Resolved — Password recovery is implemented locally

**Evidence:** The current login component in [`src/app/(auth)/auth-form.tsx`](../../src/app/(auth)/auth-form.tsx#L95) contains only email and password fields and has no recovery link or action. The auth action module exposes register, sign-in, and sign-out only ([`src/app/actions/auth.ts`](../../src/app/actions/auth.ts#L19)). `final-req.md` §3.1 and §10 require password recovery.

**Resolution:** The UI now provides a reset request form with a neutral response, a reset form, password update validation, and fixed confirmation/recovery callback routes. Unit/UI tests pass. Email delivery and the flow against a configured Supabase project remain unverified.

**Narrow fix:** Add a recovery request action and neutral confirmation UI using Supabase Auth's password recovery flow after the confirmation redirect and email provider are configured. Keep the response non-enumerating.

## Release-readiness gaps (not confirmed live defects)

- **Session refresh:** `src/proxy.ts` now refreshes cookies for `/worker/*` and `/auth/*` using `getClaims()`. `/worker` also checks claims directly. This code is unit/type/build checked but has not run against live Supabase sessions.
- **Email confirmation and profile trigger:** Registration is disabled by default unless `WORKER_PROFILE_TRIGGER_READY=true`. This flag is an operator assertion; the action does not inspect whether the trigger exists. The repository has a draft migration and local Auth config with email confirmation enabled, but neither was applied or run. Keep the flag false until the trigger and target Auth settings are applied and checked. The worker route requires verified claims; operational attendance commands must additionally verify worker status and email confirmation.
- **Worker authorization:** `src/lib/auth/authorization.ts` contains a pure eligibility rule and unit coverage, but no server-side route or data-access layer currently loads the verified user plus linked worker record and invokes it. This is expected for the current foundation slice, but the rule is not yet an enforced product boundary.
- **Supabase/RLS/deployment:** No Supabase credentials, live Auth settings, database schema, or applied RLS policies were available. No live authentication, email delivery, session refresh, or policy behavior was verified.

## Positive controls observed

- `src/lib/supabase/server.ts` is marked `server-only` and reads only the public URL and anon/publishable key through `getSupabasePublicConfig`; no service-role key is referenced by the reviewed auth code.
- Registration normalizes the name/email, validates types and lengths, and only forwards `full_name` as user metadata. It does not forward a client-selected worker category.
- Sign-in normalizes email and uses a generic credential error. Registration failures do not expose provider error detail.
- Next.js Server Actions are treated as public request entry points by the local Next 16 guide. The reviewed actions validate their `FormData` types and registration/sign-in inputs. Next.js's origin check provides CSRF protection, but it does not replace rate limiting or application authorization.
- No untrusted redirect value is returned by the current actions. `AuthForm` supports a `redirectTo` result but does not itself receive one from these actions.

## Validation performed

- Read `AGENTS.md`, `docs/architecture/authentication-architecture.md`, `docs/architecture/api-contracts.md`, and `docs/backend/implementation.md`.
- Read local Next.js 16 docs for Server Actions, cookies, and authentication under `node_modules/next/dist/docs/01-app/`.
- Read `src/lib/supabase/server.ts`, `src/lib/supabase/auth.ts`, `src/app/actions/auth.ts`, the auth form/pages, `.env.example`, and related auth tests.
- Confirmed no `.env.local` or deployed environment is present. The source now includes `src/proxy.ts` and a draft core migration; no schema was applied to PostgreSQL.
- Current local checks after the follow-up implementation: 54 Vitest tests, ESLint, TypeScript, and Webpack production build pass. Supabase SQL tests and live Auth/email were not run because no container runtime or project credentials are configured.
- Tests were not run. No live Supabase Auth or RLS calls were made.

## Skills used

- `systematic-debugging` — traced the result flow from Server Action to client form; no runtime defect reproduction was attempted because the requested review was read-only and no live credentials were available.
- Supabase skill — applied SSR, cookie refresh, secret-handling, and auth verification guidance; checked the current official Supabase SSR guide.
- Next.js local documentation — Server Actions, cookies, and authentication guides for the installed Next.js 16.4.6 package.
