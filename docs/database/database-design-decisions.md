# Database Design Decisions and Open Questions

**Status:** Proposed design; no database objects have been created.

## Decisions grounded in requirements

- Relational PostgreSQL, UUID surrogate keys, explicit foreign keys and check/unique constraints.
- Auth credentials remain in Supabase Auth; application identity links by unique Auth user ID.
- Effective-dated site, schedule, category, and wage values preserve historical calculations.
- One attendance aggregate per worker/site-local date; append-only evidence/decision history supplements current state.
- Integer Rupiah and integer time units avoid floating-point payroll errors.
- Private object storage holds photo bytes; the database stores opaque keys and hashes only.
- RLS plus server authorization; workers have ownership-scoped reads and no direct privileged writes.
- Payroll lock freezes line snapshots; post-lock corrections use separate adjustment rows.

## Trade-offs

- A Postgres outbox is acceptable only while volume and polling load fit the MVP envelope. Set expected peak/email throughput and revisit a managed queue if observed load warrants it.
- Attendance aggregate plus event history duplicates some state for fast queues and stable reports; define one transaction owner and reconciliation checks to avoid drift.
- Admin/audit target references must preserve integrity without a loose `(target_type, target_id)` pair; explicit references or a domain event target strategy need schema review.

## Blocking decisions

1. Retention/deletion rules for photos, PII, correction tokens/delivery metadata, payroll and audit records.
2. Confirm timezone and proposed site/schedule/break/wage/GPS/grace/token-expiry defaults before live configuration.
3. Existing worker-to-Auth account linking and treatment of unclaimed/duplicate identities.
4. Whether/who can resend an expired or failed correction link; whether direct admin attendance edits are allowed outside corrections.
5. Legal/accounting retention, backup cadence, RPO/RTO, availability target, data location, expected concurrency/scale.
6. Exact RLS read matrix, admin membership bootstrap/revocation, service-role boundaries, signed-photo audience.

This package does not resolve those policies. Record explicit approval in the project decision log before implementation or release.
