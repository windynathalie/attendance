# Application Sitemap

**Source:** `final-req.md` section 8 and `UX-user-flows.md` sections 3–5. Correction entry is a secure email deep link.

```mermaid
flowchart TD
  Public[Public] --> Register[Register]
  Public --> SignIn[Sign in]
  SignIn --> Recover[Password recovery]
  Register --> Confirm[Email confirmation]
  Confirm --> AccountState[Registration status]
  SignIn --> AccountState
  AccountState --> Attendance[Worker: Attendance]
  Attendance --> History[Worker: History]
  Attendance --> Account[Worker: Account]
  CorrectionLink[Secure correction email link] --> CorrectionForm[Submit correction]
  Admin[Admin shell] --> Overview[Overview]
  Admin --> Registrations[Worker registrations]
  Admin --> Workers[Workers and worker detail]
  Admin --> Review[Attendance review]
  Admin --> Missing[Missing attendance]
  Admin --> Corrections[Correction review]
  Admin --> Payroll[Weekly payroll]
  Admin --> Site[Site location]
  Admin --> Schedule[Work schedule and breaks]
  Admin --> Wages[Wage settings]
  Admin --> Audit[Audit logs]
  Admin --> Settings[System settings]
```

## Route access intent

- Public routes: register, sign in, password recovery, email-confirmation feedback, and a valid correction-link entry point.
- Worker routes: attendance, history, and account/status. The server gates attendance actions to authenticated, email-confirmed, active approved workers.
- Admin routes: all operational queues, settings, reports, and audit records. Server authorization is required on every route and command.
- An invalid, expired, or used correction link resolves to an explanatory recovery page; it must not expose token contents.

This sitemap describes destinations, not a claim that production routes currently exist. Prototype screen inventory is at [`../../ui/README.md`](../../ui/README.md).
