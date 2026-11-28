# Indexes and Constraints (Proposed)

**Integrity constraints:** unique worker Auth linkage; unique normalized email; valid worker state/category combinations; unique `(worker_id, work_date)`; unique worker-scoped idempotency key; valid timestamp ordering; unique correction-token hash; nonnegative integer Rupiah; effective-date overlap prevention for site/schedule/wage/category versions; immutable payroll lines after lock; foreign keys on concrete relationships.

**Candidate indexes, to validate from real query plans:**

| Index | Query served |
|---|---|
| unique `workers(auth_user_id)` and `workers(normalized_email)` | Identity resolution and registration uniqueness |
| `workers(status, created_at)` | Registration/admin worker queues |
| unique `attendance_days(worker_id, work_date)` | Daily uniqueness and worker history |
| `attendance_days(status, work_date)` | Review, missing, and payroll exception queues |
| `attendance_events(attendance_day_id, occurred_at)` | Evidence/history detail |
| unique photo hash on eligible evidence | Exact photo reuse checks |
| `correction_requests(status, expires_at)` and unique token hash | Pending/expiry and secure token lookup |
| `correction_email_deliveries(batch_id, status)` | Batch delivery view/retries |
| `(scope_id, effective_from, effective_to)` on version tables | Effective config lookup and overlap checks |
| `payroll_periods(start_date, end_date)` plus child FK indexes | Weekly payroll and adjustments |
| `notification_outbox(status, next_attempt_at)` | Due delivery claims |

PostgreSQL does not automatically index every referencing FK. Confirm FK indexes and representative query plans before production; avoid speculative broad indexes and partitioning for the single-site MVP.
