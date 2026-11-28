# Release verification evidence — 2026-11-28

## Automated checks

| Check | Result |
|---|---|
| ESLint (`pnpm lint`) | Pass |
| TypeScript (`pnpm typecheck`) | Pass |
| Vitest (`pnpm test`) | Pass: 86 tests in 15 files |
| Next production build (`pnpm build`) | Pass; dynamic admin/worker routes compiled |
| Hosted staging pgTAP | Pass: 82 assertions across core schema, operations, registration decisions, settings, and payroll |
| Supabase health advisors | No findings |
| Supabase performance advisors | Missing FK index and duplicate policy warnings resolved; unused-index notices remain on an empty project |
| Supabase security advisors | Six expected notices for authenticated SECURITY DEFINER RPCs; each command checks active admin/worker identity and has fixed search path/explicit grants |
| Cloudflare OpenNext bundle | Pass on GitHub Actions Linux runner (run 46135295030, commit `cd9d2b6`). The Windows bundle remains blocked by symlink restrictions. |
| Local Supabase CLI reset/test | Not run locally because Docker Desktop is unavailable; the first GitHub attempt hit Docker registry data limits and a port collision. Hosted staging pgTAP is the database verification evidence for this release. |
| Playwright/browser/device checks | Not run |

## Hosted SQL checks

The checks ran on the staging Supabase PostgreSQL 17 project inside rollback transactions. Test fixtures were not retained. Production and staging have the same ten migration versions applied; production has no admin, site settings, worker, or attendance data.

## Security and operational limits

- Supabase Free has no automatic daily backups; free projects may pause after seven days of low activity. The owner needs an offsite database and evidence export/restore plan.
- Worker photo objects live in a private bucket. Admin evidence links are signed for five minutes.
- User requests do not accept a worker ID, event timestamp, attendance status, wage, or approval authority as trusted values.
- Worker/admin mutations go through identity-checked transactional functions; direct table writes are revoked.
- Email delivery, forgotten detection, correction workflow, retention policy, and service availability guarantees are not ready for release.
- No production admin was bootstrapped and no site/rates were saved.
- GitHub Actions now has a production environment with the scoped Cloudflare token and public runtime variables. The workflow is manual only; no production Worker deployment has run yet.
