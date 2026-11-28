# API Contracts (Proposed)

**Status:** Logical contracts only; no routes or endpoints exist yet. Exact transport, URL/versioning, and hosting are undecided.

## Shared rules

- All commands require a verified Supabase session except explicitly token-authorized correction-link operations and public auth flows.
- Resolve worker identity from `auth.uid()` on the server. Never accept a worker ID as authorization input.
- Use server timestamps; ignore client clock values for attendance acceptance.
- Require an idempotency key on attendance submissions and batch sends.
- Return stable typed errors with a safe user message, machine code, and correlation ID. Do not expose SQL, tokens, storage keys, or secrets.
- Mutations append audit events and enqueue related notifications atomically with the domain change.

## Proposed operations

| Operation | Actor | Request (conceptual) | Success | Key rejection cases |
|---|---|---|---|---|
| Register | Public | full name, email, password | confirmation state; pending worker linked to Auth identity | invalid input, duplicate normalized email, rate limit |
| Decide registration | Admin | decision; category required for approve; rejection reason per confirmed policy | active/rejected state plus audit/outbox | missing category, stale state, unauthorized |
| Submit attendance | Active approved worker | action (`clock_in` or `clock_out`), idempotency key, live-capture object/hash, coordinates, accuracy | Clock-in creates `in_progress`; a valid clock-out completes the daily record and moves it to `pending_review`, both with server timestamps | inactive/pending identity, invalid transition, geofence/accuracy, duplicate/day conflict |
| Decide attendance | Admin | approve or reject; rejection reason required | reviewed state and audit | invalid submission, stale state, unauthorized |
| Send correction email batch | Admin | eligible records, idempotency key, explicit confirmation | batch and recipient statuses | duplicate active request, no longer eligible |
| Submit correction | Single-use token | claimed clock-out, explanation | pending correction; original values retained | invalid/expired/used token, invalid date/time |
| Decide correction | Admin | approve or reject; rejection reason required | decision plus recalculation/adjustment path | stale state, locked period without adjustment path |
| Update settings | Admin | typed values, effective date, confirmation | new immutable version | invalid range, conflicting effective versions |
| Lock payroll | Admin | Monday-Sunday period, confirmation | frozen lines and audit record | unresolved required exceptions or already locked |

## Error envelope (illustrative)

```json
{"error":{"code":"ATTENDANCE_LOCATION_OUTSIDE_RADIUS","message":"Your location is outside the allowed site area. Move closer to the site and try again.","correlationId":"opaque-request-id"}}
```

The concrete schema, HTTP status mapping, pagination, export format, and rate limits belong in implementation contracts after runtime selection. This is not a shipped API.

### Attendance state sequence

`clock_in` creates the day's record in `in_progress`. Only an eligible `clock_out` completes that record and transitions it to `pending_review` for admin review. A correction may also move a forgotten record into `pending_review` after submission. Neither `in_progress` nor `pending_review` is payroll eligible.
