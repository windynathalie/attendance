# Free production hosting

## Target

Use Cloudflare Workers Free with its `workers.dev` hostname and the OpenNext adapter. This keeps the existing Next.js application on a commercial-capable free host and avoids Vercel Hobby's personal-use restriction. The Workers Free allowance currently includes 100,000 requests per day and 10 ms CPU per request; review the current [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) before relying on this for payroll operations. OpenNext supports this existing App Router application, including Server Actions, route handlers, SSR, and proxy middleware. Its Node middleware support is experimental and Cloudflare's guide warns OpenNext is not fully compatible with Windows, so builds should run on Linux CI.

## Free-tier constraints

- Worker requests are subject to daily and per-request CPU limits. Monitor Worker observability and stop deployment if sustained load reaches the free limits.
- Supabase Free projects can pause after a week with low activity and do not include automatic daily backups. The owner must schedule regular database and evidence exports to an offsite location and test restoration before treating this as production payroll storage.
- Resend Free currently allows 3,000 emails per month and 100 per day. Keep provider pay-as-you-go/overages disabled so usage cannot become a charge. A verified sending domain is required for normal recipient delivery.
- No email sender, custom domain, or paid add-on is configured. A one-year Cloudflare API token with only Workers Scripts write permission is stored as the GitHub `production` environment secret.

## GitHub repository settings

Create a GitHub Actions environment named `production` and configure these variables:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID |
| `NEXT_PUBLIC_SUPABASE_URL` | Production Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Production Supabase publishable key |
| `NEXT_PUBLIC_SITE_URL` | `https://workforce-attendance.windy-nathalie.workers.dev` |

The `production` environment is configured with these values and the `CLOUDFLARE_API_TOKEN` secret. Do not add a Supabase service-role key: requests use the user's session and scoped database RPCs.

The `Quality checks` workflow uses only the staging project's public publishable key and runs lint, type, unit, Next production-build, and Cloudflare Worker-build checks. Local Supabase Docker tests are not part of CI because the runner's Docker registry pull is currently blocked; hosted staging pgTAP was run separately. The production workflow is manual only: it validates all required environment settings, builds on Linux, and deploys to Workers. Keep production settings separate from staging.

## Initial setup

1. Merge the reviewed release branch to `dev`, then run the `Deploy free Cloudflare Worker` workflow manually from `dev`.
2. The configured canonical URL is `https://workforce-attendance.windy-nathalie.workers.dev`; verify that Cloudflare reports the Worker active at this URL after deploy.
3. In Supabase production Auth settings, set the Site URL and add `/auth/confirm` and `/auth/reset-callback` under allowed redirects. Email confirmation must remain enabled.
4. Follow [admin-bootstrap.md](admin-bootstrap.md) to create the first admin membership for a verified account.
5. Sign in as that admin, open **Settings**, enter the site name and verified coordinates, set category wages, review the proposed schedule/geofence, and confirm the effective date. “Use my current position” requires a deliberate browser location grant; check that the device is physically at the site before saving.
6. Verify Auth and correction email delivery before inviting workers. Supabase's default SMTP only sends to project team addresses and is limited to 2 messages per hour, so it is not a production email service. Without a domain you control, leave email-dependent registration and correction workflows unavailable.

## Migration ledger

Production and staging each have the ten checked-in migration versions recorded in `supabase_migrations.schema_migrations`. The hosted migration tool initially assigned generated timestamps; those ledger rows were reconciled to the checked-in versions after confirming every SQL file had applied successfully. Staging pgTAP was temporary and has been removed after tests. Do not manually edit migration history again; use reviewed migrations and `supabase db push` after local Supabase reset succeeds.

## Current blockers

- The Cloudflare token and GitHub production environment are configured; the manual Worker deployment still needs to run after the release is merged to `dev`.
- No production admin account has been bootstrapped.
- Site name, site coordinates, daily category wages, retention period, and export/backup destination need owner input.
- A production-grade email sender needs a verified domain. Resend Free is the zero-cost provider option after a domain is verified.
- Supabase Free has no automatic backups or uptime commitment. Do not treat this as durable payroll storage without an owner-approved export/restore policy.
