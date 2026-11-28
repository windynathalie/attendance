# Business Rules — Workforce Attendance

Derived from [`../../final-req.md`](../../final-req.md), primarily sections 3–12. These rules are product policy; client presentation alone cannot enforce them.

## Identity and registration

1. Normalize display names by trimming ends and collapsing repeated whitespace; normalize email to lowercase for uniqueness.
2. One worker row links to exactly one Supabase Auth user ID. Email confirmation is required before attendance access.
3. New workers start `pending` with `worker_type = NULL`. Registration has no category field.
4. Approval is one atomic admin operation: require `builder` or `laborer`, set active status, approver and timestamp, effective category history, audit event, and notification intent.
5. Pending, rejected, deactivated, and deleted workers cannot submit attendance. Rejection reason policy needs confirmation.

## Attendance

1. Resolve worker identity from the authenticated user; never trust a client worker ID or timestamp.
2. A valid attempt needs live camera evidence, GPS coordinates and accuracy, server time, and an eligible state transition. Gallery uploads are prohibited.
3. Server validates GPS accuracy and distance against the effective site configuration. Proposed defaults are 100 m radius and 30 m maximum accuracy; GPS spoofing is not prevented.
4. Reject missing/invalid auth, unapproved worker, missing evidence, unacceptable accuracy, outside-geofence location, duplicate daily record, ineligible clock-out, non-increasing clock time, reused photo hash, and invalid transition.
5. Permit at most one attendance record per worker per local date. No split sessions. Enforce uniqueness and idempotency transaction-safely.
6. A clock-in opens an in-progress day; clock-out completes the daily submission for admin review. The UX flow currently appears to label accepted clock-in as pending review; resolve this mismatch before implementation (see assumptions).
7. Admin approval/rejection is audited; rejection requires a reason. Invalid attempts may remain visible for investigation but are not approved attendance.

## Forgotten clock-outs and corrections

1. Mark an in-progress record forgotten only after schedule end plus configured grace, using a race-safe recheck/lock. Do not delete it.
2. Proposed grace is 30 minutes and detection interval 15 minutes.
3. Viewing Missing Attendance never sends email. Explicit admin send includes only currently eligible forgotten records with no valid active request.
4. Track batch and recipient delivery status, retries and provider IDs; duplicate active requests are prevented. Explicit resend is available for failed/expired requests.
5. Generate cryptographically random single-use tokens, persist only hashes, and enforce configured expiry (proposed 48 hours).
6. Correction page displays original worker/date/clock-in read-only. Worker supplies only claimed clock-out and required explanation.
7. Server validates clock-out is after clock-in, not future, and belongs to the relevant local work date. It remains a self-report, not historical GPS proof.
8. Admin correction rejection requires a reason. Keep original values and every correction decision. Only approved correction is payroll eligible.

## Schedule, pay, and payroll

1. Proposed schedule: 08:00–17:00; unpaid break 12:00–13:00; 8 scheduled payable hours; 8-hour warning threshold. Values are configurable/effective-dated.
2. Reject schedule end at or before start; no overnight shifts.
3. `counted_payable = max(0, scheduled_overlap - overlapping_unpaid_breaks)`. Count no time outside schedule; paid breaks are not deducted. Show actual elapsed separately.
4. `below_minimum` is a warning/qualification flag. Pay remains proportional for approved counted hours.
5. Daily category wages and optional worker override are effective-dated, integer Rupiah. Use one consistent rounding rule; nearest whole Rupiah is proposed.
6. Only approved attendance enters payroll. Pending review, forgotten, rejected, and in-progress are excluded.
7. Weeks are Monday–Sunday in site timezone. Separate active registration count from unique attendees; report categories and combined totals.
8. Lock freezes a period snapshot. Later changes require an explicit, audited adjustment, not silent mutation.

## Security, audit, and notifications

- Enforce authorization on server and database; apply RLS to exposed tables. Workers access only their own permitted records.
- Store photos in private storage; issue short-lived signed reads only to authorized viewers.
- Keep raw correction tokens, credentials, and photo contents out of logs/audit metadata.
- Rate-limit registration, attendance, and correction endpoints.
- Audit approvals, rejections, corrections, worker status changes, and payroll/configuration changes.
- Queue notifications in an outbox. A queued/accepted request is not proof of delivery; display delivery state.
- Apply an approved retention/deletion policy while preserving required payroll/audit evidence.
