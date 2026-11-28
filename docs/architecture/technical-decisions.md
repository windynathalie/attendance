# Technical Decision Log (Initial)

| ID | Decision / constraint | Status | Reason and impact |
|---|---|---|---|
| TD-001 | Supabase Auth is the identity provider | Required by product spec | No second credential store; confirmation and recovery depend on email. |
| TD-002 | Supabase PostgreSQL is system of record with RLS | Required by product spec | Server authorization plus row-level defense in depth. |
| TD-003 | One daily attendance aggregate per worker/local work date | Required by product spec | Database uniqueness plus transaction-safe command and idempotency. |
| TD-004 | Counted hours use effective-dated schedule overlap less unpaid-break overlap | Required by product spec | Prevents current settings from silently changing historical pay. |
| TD-005 | Photo objects are private; exact reuse only via SHA-256 | Required limitation | No claim of face recognition, liveness, or GPS anti-spoofing. |
| TD-006 | Single web app plus scheduled processing initially | Proposed | Keeps MVP operationally small; revisit on measured load. |
| TD-007 | Next.js App Router + TypeScript | Candidate only | Appears in a prior plan, but the architecture note leaves runtime open; requires explicit adoption before scaffold. |
| TD-008 | Postgres outbox with transactional claim/locking | Proposed pending volume/SLA | Avoid a separate queue initially; revisit if observed load warrants it. |
| TD-009 | Email provider, deployment platform, cron mechanism | Open | No provider or hosting constraints supplied. |
| TD-010 | Existing worker account-linking procedure | Open/blocking for account-only rollout | Prevents accidental identity assignment to legacy histories. |
| TD-011 | Retention and deletion/anonymization process | Open/blocking for production | Photos, PII, audit and payroll retention need policy. |
| TD-012 | Proposed operational defaults and correction resend/manual edit policy | Open | Values/process are proposed and must be confirmed before use. |

No row means a service has been provisioned or a decision approved for production.
