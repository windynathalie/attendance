# Data Dictionary (Proposed)

**Status:** Conceptual entities; no deployed schema. Detailed SQL is not authoritative.

| Entity | Purpose | Key fields / invariants |
|---|---|---|
| `workers` | Worker identity and lifecycle | unique Auth user ID, normalized lowercase email, normalized display name, status, nullable category until approval |
| `admin_memberships` | Server-controlled admin authorization | Auth user, role, grant/revoke actor and timestamps |
| `worker_type_history` | Effective-dated Builder/Laborer assignment | worker, category, effective start/end, actor, reason |
| `site_config_versions` | Site timezone, coordinates, radius and GPS accuracy threshold | effective period, immutable values, actor |
| `schedule_versions` / `schedule_breaks` | Schedule and break rules | local start/end, payable duration, minimum threshold, named paid/unpaid intervals |
| `wage_rate_versions` | Category rates and optional worker overrides | integer Rupiah, scope, effective period |
| `attendance_days` | One daily aggregate and current review state | unique worker/work date; clock-in creates `in_progress`; valid clock-out completes the record and moves it to `pending_review`; config snapshots and idempotency |
| `attendance_events` | Append-only clock evidence and validation outcomes | kind, server time, GPS accuracy/distance, private object key, photo hash, reason |
| `correction_requests` | Single-use token and self-reported correction history | token hash only, expiry, submitted time/explanation, decision actor/time/reason |
| `correction_email_batches` / `correction_email_deliveries` | Explicit admin sends and per-recipient delivery tracking | batch actor/time, eligibility, attempt state/provider ID |
| `notification_outbox` | Durable intent and retry metadata | recipient, event/template, safe payload, attempts, next retry, provider outcome |
| `payroll_periods` / `payroll_lines` | Monday-Sunday calculations and locked snapshot | timezone, lock actor/time, category/worker totals and snapshots |
| `payroll_adjustments` | Audited changes after lock | signed hours/Rupiah, reason, actor, source reference |
| `audit_events` | Append-only business/admin actions | actor, event, target, timestamp, correlation ID, minimized metadata |

Use `uuid` surrogate identifiers, `TIMESTAMPTZ` for instants, `DATE` for site-local work dates, and `BIGINT` for Rupiah and integer duration units. Auth owns passwords; no app table duplicates credentials. Photo bytes stay in private object storage.
