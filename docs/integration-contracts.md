# Integration Contracts

**Status:** Initial boundaries · implementation details pending G4 approval.

## Required trust boundaries

- Browser uses Supabase Auth session and a public/publishable key only. It may capture camera/GPS input but does not determine worker identity, authoritative time, geofence distance, or payroll values.
- Server command layer validates the session, resolves the linked active worker, checks state transitions, validates inputs, and writes attendance/review outcomes.
- PostgreSQL stores business state and audit history. Transactions and constraints protect category approval, one-day attendance uniqueness, idempotency, correction-token consumption, payroll locking, and adjustments.
- Private object storage holds attendance photos. Access is mediated by authorization and short-lived signed reads.
- Notification outbox stores durable intent. A dispatcher sends email and records provider outcomes; a request accepted for dispatch is not equivalent to delivery.
- Scheduled forgotten-attendance detection rechecks and locks eligible rows so it cannot race a valid clock-out.

## Contract rules

1. Derive worker identity from the authenticated account; never accept a caller-selected worker ID for worker attendance commands.
2. Validate all inputs and state transitions server-side. Use server timestamps and server-computed distance/payable time.
3. Attendance submissions accept idempotency keys; retries return the prior request outcome rather than creating another record.
4. Worker endpoints expose only that worker's permitted profile, status, history, and correction state. Admin access requires a server-verified admin membership.
5. Correction email links contain random tokens while storage/logging contain only token hashes or redacted values. Links are single-use and expire according to the approved configuration.
6. Failures return a stable error code, safe user-facing message, and correlation ID. Never expose secrets, raw tokens, or private storage keys.
7. Version effective-dated schedule, site, category, and wage inputs used in attendance/payroll calculations.

## Pending detailed contracts

The exact route/function names, request/response schemas, HTTP error mapping, upload authorization protocol, webhook verification, and provider retry policy are not yet approved. Define these in `docs/architecture/api-contracts.md` and the integration handoff after product, UX, architecture, and database reviews are reconciled.
