# Error Handling and Reliability (Proposed)

**Status:** Contract guidance; not implemented.

| Category | Behavior |
|---|---|
| Validation | Field-level message and safe recovery; preserve entered values |
| Authentication/session | Explain sign-in/confirmation requirement; preserve safe return destination |
| Authorization/state | Explain unavailable action without leaking other workers' data |
| Attendance evidence | State camera/GPS/accuracy/site issue and allow retry/cancel; no misleading success record |
| Conflict/idempotent retry | Return the original processing result or a clear current-state conflict; prevent duplicates |
| Dependency unavailable | Report that the server has not accepted the action; never pretend attendance was queued offline |
| Email delivery | Distinguish queued, delivered, failed, or unknown; admin can retry explicitly |
| Internal failure | Return correlation ID; log minimized diagnostic context without secrets or raw tokens |

State changes and audit/outbox intent should commit together. Use transactions for attendance state, review decisions, correction token consumption, payroll lock, and settings versions. Background tasks recheck eligibility under a row lock and are safe to retry. Email delivery is at-least-once unless provider guarantees are known; use stable delivery identifiers and idempotent processing.

Retry intervals, timeout budgets, rate limits, and alert thresholds depend on hosting and email providers and remain open decisions.
