# Acceptance Criteria — Workforce Attendance

These checks express product outcomes; they are not test results. Test implementation must be added once the application stack exists.

## AC-01 Registration

- Given a visitor submits valid full name, email, and password, when registration succeeds, then a confirmation instruction is shown and a linked worker is pending with null category.
- The form does not request Builder/Laborer; normalized duplicate email cannot create a second worker.
- Pending registration cannot submit attendance, even through a direct server request.

## AC-02 Registration review and eligibility

- Given a pending registration, when an admin approves without a category or with an invalid category, then no approval is committed.
- When approved with Builder or Laborer, activation, category, approver/time, audit event, and notification intent are recorded atomically.
- Rejected, pending, deactivated, and deleted workers are denied attendance. Worker sees available reason/status and a next step.

## AC-03 Authentication and recovery

- Unconfirmed email cannot access attendance actions.
- Sign-in distinguishes authentication/confirmation from linked registration state without exposing sensitive account enumeration on recovery request.
- Passwords are handled by Supabase Auth; password recovery feedback reflects the request result without revealing account existence.

## AC-04 Worker-bound clock action

- Only confirmed active approved worker session can clock; server resolves identity and timestamp.
- A client-submitted different worker ID cannot change owner or access another worker's records.
- UI explains live camera/GPS before permission prompts; file/gallery selection is unavailable.
- Denied/unavailable camera or GPS, poor accuracy, outside-geofence, duplicate/slow submission, and network failure provide recovery guidance and do not imply acceptance.
- Retries with the same idempotency key do not create duplicate records.

## AC-05 Attendance integrity and review

- Invalid/missing evidence or illegal state transition is rejected with a clear reason and cannot become approved/payroll eligible.
- At most one day record exists per worker and local work date; no second session is accepted.
- A valid clock-in remains `in_progress` so an eligible clock-out can follow; the complete valid clock-in/out day moves to `pending_review` for admin review.
- Admin can inspect evidence/validation, approve with server revalidation, or reject only with a reason; each decision is audited.

## AC-06 Worker history

- Worker sees only their own records and permitted evidence; each state has readable text independent of color.
- Actual elapsed time and counted payable time are separate; pending or rejected values are not represented as finalized pay.
- Original values, correction status, decision and permitted reason are distinguishable.

## AC-07 Configuration and calculation

- Site, schedule/breaks, category and wages are effective-dated; changes preserve historical snapshots.
- End time at/before start is rejected. Time outside schedule is excluded; only overlapping unpaid break is deducted.
- Below-minimum attendance is flagged but remains proportionally payable when approved.
- Whole-Rupiah rounding is consistent and server-side.

## AC-08 Missing attendance and corrections

- Viewing dashboard does not send messages. Explicit send lists recipient count/eligibility and creates tracked batch/recipient results.
- Repeated send does not create duplicate active request; failed/expired resend is explicit and tracked.
- Invalid, expired, or used token cannot submit. Token raw value is not exposed in UI/logs; persisted value is hashed.
- Correction form shows original context read-only, validates claimed time/date/explanation, and explains its self-reported status and payroll exclusion pending review.
- Admin decision retains original values and is audited; rejection requires a reason; locked-period effect uses adjustment path.

## AC-09 Payroll

- Report covers Monday–Sunday in configured site timezone and separates Builder/Laborer/combined totals.
- Active registered workers and unique workers who attended are separate counts.
- Only approved attendance contributes; pending, forgotten, rejected, in-progress are excluded.
- Lock freezes totals; any post-lock change creates a reasoned audited adjustment.

## AC-10 Security, audit, notification, and accessibility

- RLS/server checks prevent cross-worker access and client-side role escalation; service-role credentials are absent from browser assets.
- Photos are private and signed viewing is short-lived and authorized.
- Audit includes required actor, action, timestamp, target and safe before/after metadata; never secrets/raw tokens.
- Email request state distinguishes queued/sent/provider delivered/failed/unknown as supported; failure is visible with retry path.
- Core flows work by keyboard with visible focus, labels, announced errors/status, adequate contrast, and reduced motion support.
