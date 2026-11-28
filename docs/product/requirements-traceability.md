# Requirements Traceability — Workforce Attendance

This map links source requirements to product requirements and acceptance coverage. Source references use section numbers in [`../../final-req.md`](../../final-req.md).

| Source section | Topic | Derived requirement | Acceptance |
|---|---|---|---|
| §1 | Objective, mobile MVP, audit, schedule-based pay | PR-12, PR-13, PR-15 | AC-07, AC-09, AC-10 |
| §2 | Worker/admin roles and capabilities | PR-01–PR-15 | AC-01–AC-10 |
| §3 | Registration, confirmation, category, normalization | PR-01, PR-02 | AC-01–AC-03 |
| §4 | Clocking, geofence, validation, review, one/day | PR-03–PR-06 | AC-04–AC-06 |
| §5 | Forgotten detection, email, correction link/review | PR-07–PR-10 | AC-08 |
| §6 | Schedule, hours, minimum, snapshots | PR-11, PR-12 | AC-07 |
| §7 | Wage, eligibility, weekly period, lock | PR-12, PR-13 | AC-07, AC-09 |
| §8 | Admin overview/navigation/metrics | PR-13 | AC-09 |
| §9 | Notification events and delivery tracking | PR-08, PR-14 | AC-08, AC-10 |
| §10 | Auth, RLS, storage, secrets, audit, retention | PR-01, PR-03, PR-04, PR-15 | AC-01–AC-05, AC-10 |
| §11 | MVP exclusions and limitations | Product scope and constraints | AC-04, AC-08 |
| §12 | Proposed defaults | Configurable launch defaults | AC-07–AC-09 |

## UX alignment and gaps

| UX source | Alignment | Follow-up |
|---|---|---|
| `UX-user-flows.md` §§1–3 | Worker/admin roles, access, navigation, mobile behavior align with requirements. | Keep server authorization authoritative. |
| UX §4.1 | Registration/category flow aligns. | Rejection reason remains unresolved (OD-02). |
| UX §4.2 | Sign-in, confirmation, recovery align. | Confirm neutral recovery response/account enumeration behavior during implementation. |
| UX §4.3 | Camera/GPS capture, validation, and review intent align. | Correct the flow: valid clock-in stays `in_progress`; after valid clock-out the complete day becomes `pending_review` (§§4.1, 4.4). This is a UX documentation correction, not an open product decision. |
| UX §4.6 / open points | Email resend recovery aligns partly. | Who can initiate worker resend remains open (OD-03). |
| UX §§5–7 | Admin review, payroll, accessibility/status language align. | Manual edit outside correction and retention remain open (OD-04/05). |

The `ui/` HTML/CSS/JS is a sample-data visual prototype only. Its controls use preview alerts and do not implement auth, camera/GPS, email, admin authorization, or payroll actions; it is not acceptance evidence or production behavior.
