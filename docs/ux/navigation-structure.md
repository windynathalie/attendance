# Navigation Structure

## Worker

Use a compact, persistent three-destination navigation: **Today**, **History**, and **Account**. The current attendance state and its one eligible primary action belong on Today. History opens a date or recent-record list and record details. Account shows confirmation, pending, rejected, active, or inactive state and sign-out/recovery help. A secure correction form is opened from an email link and is not added as a normal navigation item.

Pending, rejected, unconfirmed, deactivated, and deleted accounts retain access to relevant status and recovery guidance but never see an enabled attendance action. Direct route access receives the same server-enforced restriction.

## Admin

Keep these destinations available in the order below, grouping queues before configuration:

1. Overview
2. Worker registrations
3. Workers
4. Attendance
5. Missing attendance
6. Attendance corrections
7. Weekly payroll
8. Site location
9. Work schedule and breaks
10. Wage settings
11. Audit logs
12. System settings

On desktop, use a persistent labeled sidebar. On narrow viewports, collapse secondary destinations into a labeled menu while keeping the current destination obvious. Queue detail views need a visible return path and should preserve filters and list position when the user returns. Destructive/high-impact actions stay at the detail or confirmation step rather than becoming navigation shortcuts.

## Current prototype gap

`ui/app.js` defines eleven admin links and omits **System settings**, although `final-req.md` and `UX-user-flows.md` include it. Add the destination only when its actual settings scope is defined; avoid an empty catch-all page. The prototype's `Add worker` button also needs product clarification because the requirements define registration review and worker activation, but not an alternate admin-created registration flow.
