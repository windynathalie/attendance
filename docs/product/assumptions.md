# Assumptions and Open Decisions

Only assumptions already supported by the source material are recorded as defaults. No policy below is approved merely by appearing in a prototype.

## Source-backed defaults (confirm before production)

| Setting | Proposed value |
|---|---|
| Site timezone | `Asia/Jakarta` |
| Schedule | 08:00–17:00 |
| Unpaid break | 12:00–13:00 |
| Scheduled payable duration / minimum warning threshold | 8 hours |
| Geofence radius / maximum GPS accuracy | 100 m / 30 m |
| Forgotten clock-out grace / check interval | 30 minutes / 15 minutes |
| Correction token expiry | 48 hours |
| Payroll week | Monday–Sunday |
| Wage rounding | nearest whole Rupiah (recommended) |

Defaults are configurable/effective-dated where applicable; confirm values for launch.

## Open decisions

| ID | Decision needed | Why it matters | Interim handling |
|---|---|---|---|
| OD-01 | Which application framework, hosting/runtime, scheduler, and email provider? | Workspace has no production app/config; determines deployable implementation and integration contracts. | Do not assume the static prototype is production stack. |
| OD-02 | Rejection reason policy for worker registration: always required, optional, or condition-based? | Determines admin form validation and worker feedback. | Keep reason optional until policy is confirmed; do not fabricate a mandatory rule. |
| OD-03 | Who may resend an expired correction link, and can a worker request resend? | UX mentions contact/resend recovery; product spec only explicitly provides admin resend for failed/expired requests. | Provide contact/admin route; no worker self-service resend unless approved. |
| OD-04 | May admins edit submitted attendance outside the correction workflow? | Could bypass immutable history and correction audit model. | No manual edit path; use specified correction workflow and audited payroll adjustment. |
| OD-05 | Retention periods for photos, PII, audit, and notification delivery details? | Required privacy and storage lifecycle policy before production. | Keep private; do not configure destructive automated deletion without approved periods. |
| OD-06 | Confirm all proposed operational defaults in the table above. | Geofence, schedule, grace, token expiry, and timezone alter acceptance/pay. | Store versioned configurable defaults; admin confirmation before live operation. |
| OD-07 | Existing-worker account linking/onboarding procedure? | Account-based attendance requires trustworthy identity links for existing workers. | Do not enable account-only submissions for unlinked legacy workers. |

## Confirmed limitations (not open work)

The attendance review boundary is settled by `final-req.md` §§4.1 and 4.4: a valid clock-in leaves the day `in_progress`; once valid clock-in and clock-out are complete, the day moves to `pending_review`. `UX-user-flows.md` §4.3 should be corrected to show this sequence.

MVP has no face recognition, liveness check, robust image similarity detection, GPS anti-spoofing, multiple sites, overnight/split shifts, or bank transfer. Browser camera/GPS and account authentication do not prove the person or location absolutely.
