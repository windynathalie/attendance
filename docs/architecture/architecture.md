# System Architecture (Proposed)

**Status:** Engineering proposal; not implemented or approved for production.  
**Scope:** Single construction site; worker attendance, admin review, corrections, and weekly payroll.  
**Sources:** [`final-req.md`](../../final-req.md), [`UX-user-flows.md`](../../UX-user-flows.md), [`workforce-attendance-data-architecture.md`](workforce-attendance-data-architecture.md), account-based worker design.

## System boundary

Supabase Auth and PostgreSQL are product requirements. PostgreSQL is the source of truth for worker lifecycle, attendance state, configuration history, review decisions, payroll, and audit records. A responsive web client handles presentation and browser camera/GPS capture. A trusted server boundary validates the session and all commands, calculates authoritative values, accesses private photo storage, and coordinates email/background work.

```mermaid
flowchart LR
  W[Worker browser] -->|session, capture, reads| A[Web application / trusted API]
  AD[Admin browser] -->|session, commands| A
  A --> AUTH[Supabase Auth]
  A --> DB[(PostgreSQL + RLS)]
  A --> ST[(Private object storage)]
  JOB[Protected scheduled worker] --> DB
  JOB --> MAIL[Email provider]
  MAIL -->|delivery callbacks, if supported| A
```

The browser never supplies an authoritative worker ID, timestamp, distance calculation, payroll result, approval state, or configuration version. The server derives identity from the verified Supabase session, validates state transitions and GPS evidence, and persists the decision with audit data atomically.

## Boundaries

| Component | Responsibility | Trust level |
|---|---|---|
| Web client | Forms, navigation, permission guidance, live camera/GPS capture, status display | Untrusted input; no privileged secrets |
| Auth | Email/password, confirmation, recovery, session issuance | Identity provider; role is not inferred from email or user-editable metadata |
| Server API / commands | Session checks, role checks, validation, state transitions, signed photo access, error mapping | Trusted application boundary |
| PostgreSQL | Constraints, transactional state, audit/outbox, RLS | System of record |
| Private object storage | Attendance photo objects | Private by default; authorized short-lived reads |
| Scheduled processing | Forgotten attendance and outbox delivery | Protected invocation; idempotent and race-safe |
| Email provider | Confirmation, recovery, and explicitly requested notifications | External dependency; accepted request is not proof of delivery |

## Proposed deployment shape

Begin with one web application, one Supabase project, private storage, and a protected scheduled worker/outbox dispatcher. Avoid microservices and a second queue until measured traffic or operational constraints justify them. Runtime, hosting, cron mechanism, and email vendor are undecided; see [`technology-stack.md`](technology-stack.md).

Mutations go through narrow server commands (or narrowly scoped database functions where transaction atomicity requires it). Each command authenticates the actor, validates ownership and current state, writes business data plus audit/outbox records in one transaction, and returns a stable result. Read access is least-privilege and protected by both server authorization and RLS. Admin decisions re-read and revalidate the target inside the transaction.

## Invariants

- One worker/day attendance aggregate; database uniqueness and idempotency make retries safe.
- A clock-in creates `in_progress`; a valid clock-out completes the record and moves it to `pending_review` for admin review.
- Attendance and payroll decisions use site-local work dates and effective-dated settings snapshots.
- `pending_review`, `forgotten`, `rejected`, and `in_progress` attendance do not contribute to finalized payroll.
- Locked payroll is immutable; later changes create audited adjustments.
- Corrections are self-reported and never retroactively imply GPS validation.
- RLS is enabled on exposed application tables. Service-role credentials stay server-side.
- Audit records exclude passwords, raw correction tokens, and photo contents.

See [`api-contracts.md`](api-contracts.md), [`authentication-architecture.md`](authentication-architecture.md), and [`../database/database-design-decisions.md`](../database/database-design-decisions.md). Production-blocking choices include retention, proposed defaults, account linking, correction resend/manual edit policies, hosting, email and scale/SLA assumptions.
