# Backend Implementation Status

**Status:** Auth foundation implemented locally; Supabase project and worker database schema are not configured.

## Authentication boundary

- `src/lib/supabase/server.ts` creates a request-scoped Supabase SSR client using the public URL/key and Next.js cookies. It is server-only and does not read a service-role key.
- `src/lib/supabase/auth.ts` validates and normalizes registration input, lowercases email, omits client-selected worker category, and exposes generic auth results that do not disclose provider errors.
- `src/app/actions/auth.ts` provides registration, sign-in, sign-out, password-reset request, and password-update Server Actions. Every action treats form data as untrusted and returns a small safe result object.
- Password reset uses `requestPasswordReset` with a neutral response for valid and unknown addresses. `updatePassword` requires an authenticated Supabase session and enforces the same 8–128 character password range as registration.
- `src/app/auth/confirm/route.ts` verifies signup email token hashes or exchanges PKCE codes and redirects only to the configured site's fixed login path. `src/app/auth/reset-callback/route.ts` verifies recovery token hashes or exchanges PKCE codes and redirects only to `/reset-password`. Neither route honors incoming return/next parameters.
- `src/proxy.ts` refreshes Supabase cookies for `/worker/*` and `/auth/*` using `getClaims()`. Protected pages still verify claims and apply worker-level authorization themselves.
- Registration places a normalized `full_name` in Supabase Auth user metadata as a user-editable display hint only. Authorization must never depend on that metadata. A worker row in `public.workers` is not written yet: the approved schema/atomic linking mechanism does not exist.
- Registration is disabled unless the server-only `WORKER_PROFILE_TRIGGER_READY=true` flag is set. Set it only after the reviewed `auth.users` trigger migration creates the linked pending worker row; no direct public-table insert is performed by the Server Action.
- `.env.example` names only public Supabase configuration values. No production keys are present.

## Local verification

- `pnpm test` — passed (46 tests across 8 files).
- `pnpm lint` — passed.
- `pnpm typecheck` (`tsc --noEmit`) — passed.
- `pnpm build` (`next build --webpack`) — passed for `/`, `/login`, `/register`, `/forgot-password`, and `/reset-password`.

## Remaining integration work

1. Validate and apply the worker/Auth linkage migration and its pending-profile trigger, then set `WORKER_PROFILE_TRIGGER_READY=true` only in the matching environment.
2. Configure `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS origin (or localhost during local development). In Supabase Auth URL Configuration, set the Site URL and allow the exact URLs `${NEXT_PUBLIC_SITE_URL}/auth/confirm` and `${NEXT_PUBLIC_SITE_URL}/auth/reset-callback`; keep redirect allowlists specific to each environment.
3. Configure a Supabase project and password recovery email delivery/template. The reset action requests delivery but no email was sent or verified in this environment.
4. Add session refresh handling for protected pages, then resolve the worker status from the trusted database row before granting access.
5. Implement admin approval, rejection, and audit/outbox transitions.

This is not a production-ready auth deployment until schema, RLS, service configuration, confirmation/recovery delivery, and end-to-end behavior are validated.
