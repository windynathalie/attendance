# Interaction Specifications

**Canonical detail:** [`../../UX-user-flows.md`](../../UX-user-flows.md). This document summarizes cross-screen interaction contracts and decisions needed before production implementation.

## Shared behavior

- Every data-backed screen defines loading, empty, error, success, stale/offline, and session-expired behavior. Preserve unrelated entered form values on errors.
- A submission in flight disables repeat submission and communicates progress. Idempotency/replay behavior is server-owned; a retry must not create a second record.
- Statuses use the human-readable labels in `UX-user-flows.md` section 7. Pair color with visible text and, where helpful, an icon.
- A successful request is not proof of email delivery, attendance approval, or payroll finalization. State the actual result and next step.

## Worker attendance

- Show Clock In and Clock Out as independent actions. Disable each only after its value is recorded or the day has been marked absent/needs correction. Explain camera and location use before prompting for permissions.
- Capture a live camera image only; no gallery/file picker. Treat camera capture, location acquisition, review, and server submission as separate steps with retry and cancel paths.
- Display location accuracy and useful recovery when permission is denied, unavailable, inaccurate, or outside the geofence. Do not present browser time, distance, or GPS as authoritative.
- Preserve a capture during a retryable slow response. Clearly say when the server has not received a submission. Do not queue an offline action as accepted.
- Attendance status follows the independent event lifecycle in `final-req.md` §4.4: one accepted event is **In progress**; two chronological events are **Pending review**; reversed timestamps are **Needs correction**. Either event may be first. Only completed, reviewed records are eligible for payroll. Explain actual elapsed time separately from counted payable time when finalized.

Admin corrections can change clock-in, clock-out, or both with a required reason and audit record. Corrections are unavailable after the attendance enters a payroll snapshot.

## Registration and authentication

- Registration asks only for full name, email, and password. Do not collect worker category.
- Email confirmation, pending registration, rejection, active approval, deactivation, and deletion have distinct messages and available next steps.
- Password recovery gives neutral feedback so the interface does not reveal whether an address is registered. Preserve the safe intended destination after sign-in.
- Failed forms show field-level errors and a linked error summary, focus the summary after submit, and retain safe inputs.

## Admin decisions and configuration

- Registration approval requires an explicit Builder/Laborer choice; approval, category assignment, and audit outcome are one server operation. Rejection is distinct from deactivation.
- Attendance approval/rejection is deliberate and audited. Rejection requires a reason. Invalid submissions are visibly labeled as investigation items, distinct from valid records awaiting review.
- Viewing Missing Attendance never sends email. Before send, show eligible recipient count and eligibility context; report batch and per-recipient delivery outcomes and expose explicit retry/resend actions.
- Correction review presents original values beside self-reported values and explanation. Label the claimed historical clock-out as self-reported; retain history after either decision.
- Settings show current and proposed values, effective date, and impact. Saving versioned settings must not imply historical records changed.
- Payroll period lock requires a confirmation that summarizes outstanding exceptions. After lock, present changes through the audited adjustment path.

## Open product decisions (do not infer)

1. Registration rejection reason: when it is optional versus required.
2. Expired correction token recovery: whether a worker may request a new link and who initiates it.
4. Photo and personal-data retention duration and worker-facing notice.
5. Final operating values for timezone, schedule, geofence, accuracy, grace period, detection cadence, and token expiry. Defaults in `final-req.md` are proposed and require admin confirmation.
6. Scope and contents of the System Settings destination.
7. Whether admins may create a worker directly, as suggested by the prototype's unsupported “Add worker” action.

## Prototype fidelity notes

The prototype is illustrative, not functional. Before using it as a production behavior reference, reconcile the attendance screen's permission/capture progression, the admin evidence view's photo inspection, correction-token expired/used states, and explicit confirmation dialogs for email batch send and payroll lock with the canonical UX flows. Avoid relying on sample names, dates, counts, or values as requirements.
