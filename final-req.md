# Workforce Attendance Website

## Requirements and Business Rules

**Document status:** Baseline product specification\
**Product scope:** MVP --- one construction site\
**Default timezone:** `Asia/Jakarta` (configurable only if the business
later requires it)

------------------------------------------------------------------------

## 1. Product objective

Build a mobile-friendly website for construction workers to register,
clock in, clock out, and correct forgotten clock-outs. Admins manage
workers, approve registrations and attendance, configure the work site
and schedule, and review weekly hours and wages.

The system must preserve a reliable audit trail and calculate payable
hours from the configured work schedule---not simply from the total time
between clock-in and clock-out.

## 2. User roles

### 2.1 Worker

A worker can: - Register with their full name, email address, and a
password. - Sign in with their email and password. - See whether
registration is pending, approved, or rejected. - Clock in and clock out
independently using a live camera capture and device GPS while signed in
and approved. - View their attendance history and status.

A worker cannot: - Choose their own worker category (Builder or
Laborer). - Approve their registration or attendance. - Change their
name, worker category, clock-in time, clock-out time, or GPS coordinates
after submission. - Upload a photo from the gallery or file picker. -
Change wage rates, work schedules, site location, or payroll.

### 2.2 Admin

An admin can: - Review, approve, or reject worker registrations. -
**Choose Builder or Laborer during registration approval.** - Activate,
deactivate, and soft-delete workers. - Configure the active work-site
location, geofence radius, and GPS accuracy limit. - Configure work
hours, minimum-hour threshold, and breaks. - Configure daily wage rates
by worker category and optionally override a rate for an individual
worker. - Review attendance, approve or reject valid attendance, and
inspect invalid submissions. - Correct clock-in and clock-out times with
a reason and audit trail. - Update attendance data each night to mark
active workers with neither time recorded as absent. - Review missing
clock-outs and explicitly send correction emails to affected workers. -
Approve or reject submitted attendance corrections. - View weekly
dashboards and export reports. - Lock payroll periods and create audited
adjustments when required. - Review audit logs.

## 3. Registration requirements

### 3.1 Worker registration form

Required fields: - Full name - Email address - Password

Email addresses must be confirmed before the account can be used. The
password is managed by Supabase Auth and must never be stored as
plaintext by the application. Password recovery uses the configured
email delivery service.

The worker must **not** be asked to select Builder or Laborer.

### 3.2 Registration lifecycle

1.  Worker submits their full name, email address, and password.
2.  Supabase Auth creates the account; the worker confirms their email.
3.  The server validates required fields, normalizes the name, and saves
    the linked worker registration with status `pending` and
    `worker_type = NULL`.
4.  Admin reviews the request.
5.  On approval, the admin must choose `builder` or `laborer`.
6.  The system saves the chosen category, approving admin, approval
    timestamp, and status `active` as one atomic operation.
7.  On rejection, the admin records a reason where appropriate; the
    worker remains unable to attend.
8.  A signed-in worker can clock in or out only when their linked worker
    record is active and approved. Pending, rejected, deactivated, or
    deleted workers cannot submit attendance.

### 3.3 Name and email uniqueness

-   Normalize names by trimming leading/trailing spaces and collapsing
    repeated whitespace for consistent display and search.
-   Enforce unique email addresses using normalized lowercase email.
-   Link each worker record to exactly one Supabase Auth user ID and
    enforce that linkage in the database.

### 3.4 Worker category ownership

-   `worker_type` is not supplied by the worker registration form.
-   Pending registrations have a null category.
-   Admin approval requires a category selection.
-   The server must reject an approval request if the category is
    missing or is not one of `builder` or `laborer`.
-   A category change after approval is an admin-only action, must be
    audited, and should have an effective date so historical payroll is
    not rewritten.

## 4. Attendance requirements

### 4.1 Clock-in and clock-out

Each clock-in and clock-out attempt requires: - An authenticated
Supabase Auth session linked to the active, approved worker record. The
server derives worker identity from the authenticated user ID; the
worker cannot select or submit another worker identity. - A live camera
photo captured in the browser. - GPS coordinates and reported GPS
accuracy. - A server-generated timestamp. - A valid attendance state
transition. Clock-in and clock-out are independent events and either
event may be submitted first.

Gallery/file uploads are not allowed. The MVP detects exact photo reuse
using a SHA-256 hash. It does not perform face recognition, liveness
detection, or robust image similarity matching.

### 4.2 Site geofence

Admin configures: - Site latitude and longitude. - Allowed radius
(proposed default: 100 metres). - Maximum acceptable GPS accuracy
(proposed default: 30 metres).

The server calculates distance from the configured site and validates
the reported accuracy. These values are proposed defaults and must be
configurable. Browser GPS can be inaccurate or spoofed; this MVP does
not claim to prevent GPS spoofing.

### 4.3 Attendance validation

Automatically reject an attendance action if required data is missing or
invalid, including: - Missing or invalid authentication, or no linked
active approved worker. - Missing photo or GPS data. - GPS accuracy
outside the configured limit. - Location outside
the configured radius. - Duplicate clock-in for the same worker and work
date. - Duplicate clock-out for the same worker and work date. - Exact
photo hash already used. - Invalid or disallowed state transition.

A single event remains incomplete and is not eligible for review or
payroll. When both events exist in chronological order, the record moves
to `pending_review`. If timestamps are reversed, it moves to
`needs_correction` and cannot be approved or paid until an admin corrects
the values. A failed action must return a clear error and must not create
a misleading approved attendance record.

### 4.4 Admin review

-   A complete, valid clock-in/out record is saved as `pending_review`.
-   A record with only one event remains `in_progress` and is excluded
    from payroll.
-   A record with neither event is marked `absent` only through the
    admin's explicit nightly **Update attendance data** action.
-   Admin must approve or reject it before it contributes to finalized
    payroll.
-   Admin rejection requires a reason.
-   Admin approval must be server-validated and audited.
-   Invalid actions are automatically rejected by validation and remain
    visible to admins for investigation where useful.

### 4.5 One attendance record per day

MVP rule: - One attendance record per worker per local work date. - One
clock-in and one clock-out event may be recorded independently per day.
- No split shifts or repeated events of the same kind. - Enforce this
with a database unique constraint and transaction-safe server logic. -
Use idempotency keys to prevent duplicate records when a worker retries
after a slow network response.

## 5. Forgotten clock-out and correction

### 5.1 Detection

-   If a worker has clocked in but has no clock-out after the configured
    workday end plus a grace period, mark the attendance `forgotten`.
-   Proposed default grace period: 30 minutes.
-   A scheduled background task checks at a regular interval (proposed:
    every 15 minutes).
-   The job must be race-safe: if a clock-out arrives while the job is
    running, it must not incorrectly mark the record forgotten.

At the end of the day, an admin explicitly runs **Update attendance
data** for the local work date. Active workers with no attendance row
receive an `absent` row. Rows with either event recorded remain
incomplete and are not marked absent. An absent or incomplete row can
later be corrected by an admin with a reason and audit entry.

### 5.2 Admin-triggered email

-   Admin has a Missing Attendance dashboard.
-   Opening the dashboard does not send email.
-   Admin clicks **Send email to all affected workers**.
-   The backend sends only to eligible workers whose records are
    currently missing a clock-out and who have not already received a
    valid correction request for that record.
-   Do not email every registered worker.
-   Track email batches, per-recipient status, retries, and provider
    message IDs.
-   Repeated clicks must not create duplicate active correction
    requests. Provide an explicit resend action for failed or expired
    requests.

### 5.3 Secure correction link

-   Generate a cryptographically random, single-use token for each
    correction request.
-   Store only a hash of the token.
-   Proposed expiry: 48 hours.
-   The email link opens a correction page showing the worker identity,
    work date, and original clock-in.
-   Worker enters the actual clock-out time and a required explanation.
-   Worker cannot change the original clock-in, worker identity, worker
    category, or site.
-   Server validates that the submitted clock-out is after clock-in, is
    not in the future, and belongs to the relevant work date under the
    configured timezone.
-   The system records that this is a self-reported correction; it
    cannot retroactively verify the worker's GPS position at the claimed
    clock-out time.

### 5.4 Correction review

-   Submitted correction moves the attendance to `pending_review` and
    creates a correction record.
-   Admin approves or rejects the correction.
-   Rejection requires a reason.
-   Only an approved corrected attendance can contribute to payroll.
-   The original values and all correction decisions remain in the audit
    history.

## 6. Work schedule and hours

### 6.1 Default schedule

Proposed default: - Start: 08:00 - End: 17:00 - Unpaid break:
12:00--13:00 - Scheduled payable duration: 8 hours - Minimum-hours
threshold: 8 hours, used as a warning/qualification flag rather than a
zero-pay cliff.

All schedule values and breaks must be admin-configurable and
effective-dated.

### 6.2 Hour definitions

Store and display separate values: - **Actual elapsed hours:** clock-out
minus clock-in. - **Counted payable hours:** overlap of attendance with
the configured schedule, less overlapping unpaid breaks. - Optional
**actual net hours:** actual elapsed time less applicable unpaid breaks.

Counted hours must not include time before schedule start or after
schedule end.

Formula:

`scheduled_overlap = max(0, min(clock_out, schedule_end) - max(clock_in, schedule_start))`

`counted_hours = max(0, scheduled_overlap - unpaid_break_overlap)`

Paid breaks are not deducted. Breaks outside the scheduled overlap do
not reduce counted hours.

### 6.3 Minimum hours

-   If counted hours are below the configured minimum, set
    `below_minimum = true`.
-   This flag is visible in reports.
-   Because the selected wage model is proportional, a worker below the
    minimum still earns proportionally for approved counted hours. Do
    not silently convert this into zero pay.
-   If the business later wants a minimum-hours eligibility rule that
    changes pay, it must be explicitly approved as a new payroll policy.

### 6.4 Schedule history

-   Schedule and break changes must be effective-dated.
-   Attendance must retain the schedule version or a calculation
    snapshot used for that date.
-   Later schedule changes must not silently recalculate historical
    approved payroll.

MVP does not support overnight shifts. Reject invalid schedule
configurations where end is not after start.

## 7. Wage and payroll rules

### 7.1 Wage configuration

-   Admin configures a daily wage for Builder and a daily wage for
    Laborer.
-   Optionally support a worker-specific override.
-   Wage rates are effective-dated.
-   Store currency amounts as integer Rupiah (`BIGINT`), not
    floating-point values.

### 7.2 Proportional wage calculation

`hourly_rate = daily_wage / scheduled_payable_hours`

`earned_daily_wage = hourly_rate * counted_payable_hours`

Example: daily wage Rp150,000 and scheduled payable hours 8: - Hourly
rate = Rp18,750 - Counted hours = 7 - Earned wage = Rp131,250

Define a consistent rounding rule (recommended: round to the nearest
whole Rupiah) and use it consistently in server-side calculations.

### 7.3 Payroll eligibility

Only approved attendance contributes to finalized payroll: -
`pending_review`: excluded until approved. - `forgotten`: excluded until
corrected and approved. - `rejected`: excluded. - `in_progress`:
excluded. - `approved`: eligible.

### 7.4 Weekly period

-   Weekly reporting period is Monday through Sunday in the configured
    site timezone.
-   Show builder and laborer totals separately and combined.
-   Distinguish total active registered workers from unique workers who
    attended during the period.
-   Show hours, wages, missing attendance, pending attendance approvals,
    pending registrations, and correction status.
-   Payroll lock prevents silent changes. Post-lock corrections require
    an explicit adjustment record and audit trail.

## 8. Admin dashboard

Recommended navigation: 1. Overview 2. Worker Registrations 3. Workers
4. Attendance 5. Missing Attendance 6. Attendance Corrections 7. Weekly
Payroll 8. Site Location 9. Work Schedule & Breaks 10. Wage Settings 11.
Audit Logs 12. System Settings

Overview should show: - Active Builder count - Active Laborer count -
Unique workers who attended this week - Approved counted hours -
Approved wage total - Missing clock-outs - Attendance pending review -
Corrections pending review - Registrations pending approval

## 9. Notifications

Send or queue notifications for: - New worker registration → admin. -
Registration approval/rejection → worker. - Valid attendance awaiting
review → admin. - System-rejected attendance requiring admin awareness →
admin dashboard and, where configured, email. - Admin-triggered
missing-attendance email → only affected workers. - Correction submitted
→ admin. - Correction approved/rejected → worker. - Email failure →
admin-visible delivery status and retry option.

Use an email outbox/queue pattern. An API accepting an email request
does not prove delivery. Track provider delivery/failure webhooks where
supported.

## 10. Security and privacy requirements

-   Admin and worker authentication through Supabase Auth. Workers use
    email and password; require email confirmation before attendance
    access and provide a password recovery flow.
-   Enforce admin roles on the server and in database policies.
-   Derive worker identity from the authenticated Supabase user ID and
    enforce worker-to-record ownership in server logic and RLS policies.
-   Workers do not receive admin credentials or service-role keys.
-   Keep Supabase service-role credentials server-side only.
-   Use Row Level Security (RLS) for database access.
-   Store attendance photos in a private storage bucket.
-   Use short-lived signed URLs for authorized photo viewing.
-   Never expose raw correction tokens in logs.
-   Rate-limit registration, attendance, and correction endpoints.
-   Validate every action server-side; never trust browser timestamps or
    calculated distances.
-   Audit approvals, rejections, corrections, wage changes, schedule
    changes, and worker status changes.
-   Apply a defined retention policy for photos and personal data.

## 11. MVP exclusions and limitations

Excluded: - Face recognition. - Liveness detection. - Strong biometric
identity proof. - GPS anti-spoofing. - Multiple sites. - Overnight
shifts. - Split shifts. - Multiple attendance sessions per day. -
Automatic payroll bank transfer.

Important limitations: - An authenticated account does not prove who is
using the device. - Browser camera capture does not prove who is in the
photo. - Browser GPS can be spoofed or inaccurate. - A forgotten
clock-out correction is a worker self-report and requires admin review.

## 12. Proposed defaults requiring admin confirmation

  Setting                          Proposed default
  ------------------------------ ------------------
  Timezone                             Asia/Jakarta
  Work schedule                        08:00--17:00
  Unpaid break                         12:00--13:00
  Scheduled payable hours                         8
  Minimum-hours threshold                   8 hours
  GPS radius                             100 metres
  Maximum GPS accuracy                    30 metres
  Forgotten clock-out grace              30 minutes
  Forgotten detection interval           15 minutes
  Correction token expiry                  48 hours
  Weekly period                      Monday--Sunday

These are implementation defaults, not immutable business requirements.
