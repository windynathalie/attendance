# UX Flow Index

**Status:** Handoff index; detailed flows remain in [`../../UX-user-flows.md`](../../UX-user-flows.md).

`UX-user-flows.md` is the canonical, detailed flow specification. It already covers worker registration and eligibility, sign-in and recovery, clock-in/out, history, secure corrections, and admin registration, attendance, missing-attendance, correction, settings, and payroll flows. This file avoids copying those flows so there is one source to maintain.

## Implementation mapping

| Journey | Canonical flow section | Prototype screen(s) |
|---|---|---|
| Register, confirm email, await admin decision | 4.1 | `ui/pages/register.html`, `email-confirmation.html` |
| Sign in and recover password | 4.2 | `ui/pages/login.html` |
| Submit clock-in/out | 4.3 | `ui/pages/worker-attendance.html` |
| Review history and correction state | 4.4 | `ui/pages/worker-history.html` |
| Submit secure missing clock-out correction | 4.5 | `ui/pages/correction-form.html` |
| Review registration | 5.1 | `ui/pages/registrations.html` |
| Review attendance | 5.2 | `ui/pages/attendance-review.html` |
| Email eligible workers about missing attendance | 5.3 | `ui/pages/missing-attendance.html` |
| Review corrections | 5.4 | `ui/pages/corrections.html` |
| Configure site, schedule, wages | 5.5 | `site-settings.html`, `schedule-settings.html`, `wage-settings.html` |
| Review weekly payroll and lock period | 5.6 | `ui/pages/payroll.html` |

## Handoff rules

- Read the corresponding flow in `UX-user-flows.md` before implementing its screen.
- Treat the static HTML preview as visual guidance with sample data. It is explicitly not connected to authentication, camera/GPS, email, or payroll services ([`../../ui/README.md`](../../ui/README.md)).
- Keep system state and user-facing status language aligned with `final-req.md` and section 7 of the canonical flow document.
- Unsettled UX/product policies are listed in section 8 of the canonical flow document and [`interaction-specifications.md`](interaction-specifications.md); do not resolve them by implication in screen copy.
