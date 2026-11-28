# Product Requirements — Workforce Attendance

**Status:** Derived baseline; open policies remain unapproved.  
**Source of truth:** [`../../final-req.md`](../../final-req.md)  
**Related UX:** [`../../UX-user-flows.md`](../../UX-user-flows.md)

## Objective and scope

Provide a mobile-friendly attendance website for workers at one construction site and an admin experience for registration, attendance, configuration, corrections, and weekly payroll. The system records a reliable history and computes payable time from the effective work schedule. The MVP excludes multiple sites, overnight shifts, split shifts, biometric identity checks, GPS anti-spoofing, and bank transfers.

## Actors

- **Visitor / unconfirmed account:** can register, sign in, recover a password, and confirm email; cannot submit attendance.
- **Worker:** can inspect account and attendance status, submit eligible attendance, view history, and submit an emailed missing-clock-out correction. Identity is resolved from the authenticated account.
- **Admin:** can review registrations and attendance, assign worker category, manage workers and settings, send eligible correction emails, review corrections, inspect reports/audit history, and lock payroll.

## Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| PR-01 | Register with full name, email, and password; normalize name and email; confirm email; create a pending worker linked one-to-one to the Auth account; never collect worker category at registration. | Must |
| PR-02 | Admin approval atomically assigns Builder or Laborer, activating the worker and recording approver/time. Rejection leaves attendance unavailable and records a reason where policy requires. | Must |
| PR-03 | Only a confirmed, active, approved worker may submit attendance. Server derives worker identity and timestamp; worker cannot supply another identity or edit submitted evidence. | Must |
| PR-04 | Each clock action requires live browser camera capture, GPS coordinates/accuracy, an allowed state transition, server-side geofence validation, and exact SHA-256 photo-reuse detection. No gallery upload. | Must |
| PR-05 | Enforce one daily attendance record per worker per site-local work date and idempotent retries; reject invalid data/transitions clearly without creating an approved record. | Must |
| PR-06 | Admin reviews valid attendance and records an audited approval or rejection (rejection requires a reason). Keep invalid attempts inspectable where useful. | Must |
| PR-07 | Detect forgotten clock-outs after scheduled end plus grace using a race-safe scheduled job; retain them for correction. | Must |
| PR-08 | Admin explicitly sends correction requests only to eligible affected workers. Track batches and recipient delivery/retry/provider outcomes; repeated sends do not create duplicate active requests. | Must |
| PR-09 | Correction links use random single-use tokens stored as hashes and expire after the configured period. Worker submits a self-reported local clock-out and explanation; server validates it and preserves original values. | Must |
| PR-10 | Admin approves/rejects corrections; rejection requires a reason. Only approved corrected attendance is payroll-eligible; locked periods require audited adjustments. | Must |
| PR-11 | Effective-dated schedule, break, site, category, and wage settings preserve historical snapshots. Reject overnight schedule configuration. | Must |
| PR-12 | Distinguish actual elapsed time from schedule-overlap payable time less overlapping unpaid breaks. Below-minimum time is flagged, not reduced to zero pay. Calculate proportional daily wages in whole Rupiah with a consistent rounding rule. | Must |
| PR-13 | Report Monday–Sunday periods in site timezone, category and combined totals, active workers separately from unique attendees, exceptions, hours, and wages. Support export and payroll locking/adjustments. | Must |
| PR-14 | Queue notifications through a durable outbox and expose delivery state; request acceptance is not delivery confirmation. | Must |
| PR-15 | Enforce server authorization and RLS, private photo storage and short-lived signed reads, rate limits, secret protection, token-log hygiene, audit history, and approved retention rules. | Must |

## Non-functional requirements

- **Security:** server authorization is authoritative; service-role credentials remain server-only; RLS protects exposed data; worker reads are owner-scoped.
- **Integrity:** state-changing operations are transactional, audited, and safe under retries/races.
- **Privacy:** photos remain private; no raw correction token in logs; define data retention before production.
- **Accessibility/usability:** mobile-friendly, keyboard-operable, visible focus, labeled controls, text status in addition to color, actionable errors, reduced-motion support, and readable contrast.
- **Time and money:** persist UTC instants and local work dates; use the effective site timezone; store Rupiah as integer values.
- **Honest feedback:** distinguish pending review, approval, email delivery, payroll eligibility, and lock state.

## Technical constraints and limitations

The requirements select Supabase Auth/Postgres/RLS and private Supabase Storage. There is no production application, migrations, package manifest, or test suite in this workspace. Framework, hosting/runtime, scheduler, and email provider remain open. Browser camera/GPS cannot prove identity or prevent spoofing; exact hash matching is not image similarity or liveness detection.

## Open policy decisions

See [`assumptions.md`](assumptions.md). Do not turn proposed defaults or unresolved policy into immutable behavior without confirmation.
