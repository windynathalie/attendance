# User Stories — Workforce Attendance

Acceptance references are in [`acceptance-criteria.md`](acceptance-criteria.md); source traceability is in [`requirements-traceability.md`](requirements-traceability.md).

## Worker

- **US-W01 Registration:** As a visitor, I want to register with my name, email, and password so that I can request worker access. (AC-01)
- **US-W02 Account status:** As a worker, I want to understand confirmation, pending, rejected, active, or inactive status so I know what I can do next. (AC-02)
- **US-W03 Sign-in/recovery:** As a worker, I want email/password sign-in and password recovery so I can regain account access safely. (AC-03)
- **US-W04 Clock action:** As an active worker, I want to submit clock-in/out with live photo and location so my attendance can be reviewed. (AC-04–05)
- **US-W05 History:** As a worker, I want to see my daily times, review state, counted hours when finalized, and correction outcomes. (AC-06)
- **US-W06 Correct forgotten clock-out:** As an affected worker, I want an emailed secure link to submit a self-reported clock-out and explanation. (AC-08)

## Admin

- **US-A01 Review registration:** As an admin, I want to approve with a required category or reject with an appropriate reason so only eligible workers attend. (AC-02)
- **US-A02 Review attendance:** As an admin, I want to inspect event evidence and record a reasoned decision so invalid or unreviewed attendance is not treated as approved. (AC-05)
- **US-A03 Manage workers/settings:** As an admin, I want effective-dated site, schedule, category, and wage settings so future records use the right configuration while history stays stable. (AC-07)
- **US-A04 Resolve missing attendance:** As an admin, I want to review eligible missing clock-outs and explicitly send tracked correction emails. (AC-08)
- **US-A05 Review correction:** As an admin, I want to compare original and claimed values and approve or reject with an audit trail. (AC-08)
- **US-A06 Review payroll:** As an admin, I want weekly category totals, exceptions, export, and a lock/adjustment path so payroll is understandable and controlled. (AC-09)
- **US-A07 Operate securely:** As an admin, I want delivery failures, audit events, and operational state visible so I can resolve issues. (AC-10)
