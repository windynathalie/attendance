# UX & User Flows — Workforce Attendance Website

**Source:** [`final-req.md`](final-req.md)  
**Status:** UX proposal for the MVP  
**Product scope:** One construction site; worker and admin experiences  
**Timezone:** Asia/Jakarta by default; display timestamps with an explicit local date/time.

## 1. Experience goals

- Let a worker understand their account and attendance status before attempting an action.
- Make clock-in/out a short, guided process that explains camera and location needs before requesting permissions.
- Never make an invalid or unreviewed attendance action look approved or payable.
- Help admins process the highest-impact queues first: registrations, attendance, missing clock-outs, and corrections.
- Show why an action failed and what the user can do next.
- Preserve an understandable history of submitted values, review decisions, and corrections.

## 2. Roles and access

| Role/state | Available experience |
|---|---|
| Signed-out visitor | Register, sign in, recover password; open a valid correction email link |
| Worker, email unconfirmed | Confirmation instructions and resend option; no attendance actions |
| Worker, pending registration | Pending status and sign-out; no attendance actions |
| Worker, rejected registration | Rejection status and recorded reason if provided; no attendance actions |
| Active approved worker | Attendance, history, correction status, account sign-out |
| Deactivated/deleted worker | Account status and support/contact direction; no attendance actions |
| Admin | Admin overview, queues, configuration, reports, payroll lock/adjustments, audit logs |

Authorization is enforced by the server. Hiding a control in the UI is not an access control. A worker identity is always resolved from the signed-in account.

## 3. Information architecture

### Worker navigation

1. **Home / Attendance** — current attendance state, primary clock action, latest status and relevant guidance.
2. **History** — attendance by work date, status, clock times, counted hours when finalized, and correction status.
3. **Account** — registration/account status, email confirmation guidance where relevant, password recovery/sign-out.

Correction submission is reached through a secure email link, not ordinary worker navigation. Expired or already-used links provide a recovery path to contact the admin / request a resend.

### Admin navigation

1. **Overview** — counts and links into work queues.
2. **Worker Registrations** — review pending registrations and assign Builder/Laborer on approval.
3. **Workers** — active/inactive workers and worker detail/history.
4. **Attendance** — pending review and invalid submissions.
5. **Missing Attendance** — forgotten clock-outs, eligible email recipients, delivery results.
6. **Attendance Corrections** — submitted corrections awaiting a decision.
7. **Weekly Payroll** — Monday–Sunday totals, category breakdowns, worker details, export, and lock state.
8. **Site Location**, **Work Schedule & Breaks**, **Wage Settings** — effective-dated configuration.
9. **Audit Logs** — searchable history of administrative and payroll changes.
10. **System Settings** — operational settings and email delivery state as applicable.

On narrow screens, keep the current destination and primary action obvious; secondary admin destinations may collapse into a labeled menu. Keep labels visible and preserve navigation state when returning from a detail view.

## 4. Worker flows

### 4.1 Register and become eligible

```mermaid
flowchart TD
  A[Open registration] --> B[Enter full name, email, password]
  B --> C{Client validation passes?}
  C -- No --> B
  C -- Yes --> D[Submit registration]
  D --> E{Account created?}
  E -- No --> F[Explain issue; retain safe form values; retry or recover]
  F --> B
  E -- Yes --> G[Show email confirmation instructions]
  G --> H[Confirm email]
  H --> I[Sign in]
  I --> J[Show registration pending]
  J --> K{Admin decision}
  K -- Approve with category --> L[Show active status and attendance entry point]
  K -- Reject --> M[Show rejected status and reason, if provided]
```

**Interaction requirements**

- The form asks only for full name, email, and password. Do not ask the worker to choose a category.
- Use visible labels, appropriate email/password input types, password manager support, and paste support.
- Validate after the user finishes a field and on submit. On submit failure, show a linked error summary plus inline errors; move focus to the summary. Do not rely on color alone.
- Distinguish “account created,” “email not confirmed,” “registration pending,” “rejected,” and “active.” These are different states with different next steps.
- Do not imply email delivery merely because registration was accepted. Show confirmation/resend feedback from the actual request result.
- Pending and rejected workers cannot reach camera/GPS submission actions, including through a direct URL.

### 4.2 Sign in and password recovery

```mermaid
flowchart LR
  A[Sign-in] --> B[Enter email and password]
  B --> C{Authenticated and email confirmed?}
  C -- No --> D[Explain whether credentials or confirmation are needed]
  D --> B
  C -- Yes --> E{Linked worker state}
  E -- Pending --> F[Pending status]
  E -- Rejected --> G[Rejection status]
  E -- Inactive --> H[Inactive status and support direction]
  E -- Active --> I[Attendance home]
  A --> J[Forgot password]
  J --> K[Request recovery email]
  K --> L[Show neutral confirmation and recovery instructions]
```

Password recovery should avoid revealing whether an email is registered. A successful sign-in should return the worker to the intended destination when safe, otherwise to Attendance home.

### 4.3 Clock in or clock out

```mermaid
flowchart TD
  A[Attendance home] --> B{Worker is active and approved?}
  B -- No --> C[Show account status; no attendance CTA]
  B -- Yes --> D[Show Clock In and Clock Out]
  D --> E{Selected event already recorded?}
  E -- Yes --> F[Disable that event button]
  E -- No --> H[Explain live camera and location requirements]
  H --> I[Capture live photo and request current location]
  I --> J{Camera and GPS available and valid?}
  J -- No --> K[Explain exact issue and recovery; allow retry or cancel]
  K --> H
  J -- Yes --> L[Review capture and submit]
  L --> M[Server validates identity, event uniqueness, photo hash, location and accuracy]
  M --> N{Accepted?}
  N -- No --> O[Show reason; no event is recorded]
  N -- Yes --> P{Both timestamps exist?}
  P -- No --> Q[Show In progress; keep the other event available]
  P -- Yes, chronological --> R[Show Pending review]
  P -- Yes, reversed --> S[Show Needs correction]
  R --> T[Admin decision]
  T --> U[Show approved or rejected status; rejection includes reason]
```

**Interaction requirements**

- Show both Clock In and Clock Out actions. Enable each independently until its timestamp is recorded; either event may be submitted first.
- Before permission prompts, explain why a live camera image and location are required. Do not offer a gallery/file picker.
- Present capture, location acquisition, and submission as distinct steps with progress and retry/cancel controls. Do not imply that client time or distance is authoritative.
- Keep a captured image preview private to the signed-in worker submission. Do not expose another worker’s photo.
- Disable repeat submission while a request is in flight; use an idempotency key across retries. A slow response should preserve the capture and show a clear retry/check-status path.
- After the first accepted event, label the record **In progress** and leave the other event available. After the second accepted event, use **Pending review** if chronological or **Needs correction** if reversed. Neither state is payroll eligible until the admin review and correction are complete.
- For a completed day, show actual elapsed time separately from counted payable hours once calculated. Explain below-minimum status without implying zero pay.
- Do not allow repeated clock-in or clock-out events on the same day. If the timestamps arrive out of chronological order, keep the record out of payroll until an admin corrects it.
- Absence is marked only when an admin clicks Update attendance data at the end of the day and neither event exists. A single recorded event remains incomplete.

### 4.4 View history and correction status

```mermaid
flowchart LR
  A[History] --> B[Choose work date or review recent list]
  B --> C[Attendance detail]
  C --> D[Clock events and review state]
  C --> E[Actual elapsed and counted hours, when available]
  C --> F[Correction request and decision, when applicable]
```

Use text labels for statuses (for example, In progress, Pending review, Approved, Rejected, Forgotten, Correction pending). Color may reinforce a status but must not carry it by itself. History should distinguish original attendance values from corrected values and show the admin decision/reason where permitted.

### 4.5 Submit a missing clock-out correction

```mermaid
flowchart TD
  A[Admin explicitly sends email to eligible workers] --> B[Worker opens secure link]
  B --> C{Token valid, unused and unexpired?}
  C -- No --> D[Explain expired/used link and how to contact admin]
  C -- Yes --> E[Show worker, work date and original clock-in]
  E --> F[Enter actual clock-out and required explanation]
  F --> G{Values valid for work date and after clock-in?}
  G -- No --> H[Inline error and keep entered values]
  H --> F
  G -- Yes --> I[Submit correction]
  I --> J[Show correction pending admin review]
  J --> K{Admin decision}
  K -- Approve --> L[Show corrected attendance approved]
  K -- Reject --> M[Show rejection and reason]
```

**Interaction requirements**

- Opening the email link must not submit anything. Display the worker identity, work date, and original clock-in as read-only context.
- Ask only for the claimed clock-out time and required explanation. State plainly that this is self-reported and does not verify GPS at that historical time.
- Validate against the configured site timezone: after original clock-in, not in the future, and on the relevant work date. Explain a time/date mismatch next to the field.
- Make the single-use and expiry behavior understandable. Do not expose the token in UI text, analytics, or logs.
- On submission, explain that the correction is pending review and excluded from payroll until approved. Preserve original values in the history view.

## 5. Admin flows

### 5.1 Review worker registration

```mermaid
flowchart TD
  A[Overview: registrations pending] --> B[Open registration queue]
  B --> C[Review name, email and request details]
  C --> D{Decision}
  D -- Approve --> E[Choose Builder or Laborer]
  E --> F{Category selected?}
  F -- No --> E
  F -- Yes --> G[Confirm approval]
  G --> H[Atomically activate, assign category and audit]
  D -- Reject --> I[Enter rejection reason where appropriate]
  I --> J[Confirm rejection and audit]
  H --> K[Queue worker notification]
  J --> K
```

The category selection is required and must be explicit at approval. Prevent accidental approval with no category. Keep rejection distinct from deactivation, and show notification delivery status separately from the underlying decision.

### 5.2 Review attendance

```mermaid
flowchart TD
  A[Overview: attendance pending] --> B[Open queue and filter by date, worker, status]
  B --> C[Inspect event details, photo and validation facts]
  C --> D{Decision}
  D -- Approve --> E[Server revalidates and records approval]
  D -- Reject --> F[Enter required rejection reason]
  F --> G[Record rejection]
  E --> H[Update worker status and payroll eligibility]
  G --> H
```

Show clock-in/out timestamps, photo, GPS coordinates/accuracy, distance result, and relevant validation status in a coherent record view. Make invalid submissions visible in a separate investigation state so admins do not mistake automatic rejection for a reviewable valid event. Approval/rejection must require a deliberate action and leave an audit entry.

### 5.3 Find missing clock-outs and send correction emails

```mermaid
flowchart TD
  A[Open Missing Attendance] --> B[Review eligible forgotten records and previous sends]
  B --> C[Select Send email to all affected workers]
  C --> D[Show recipient count and confirm explicit send]
  D --> E[Create tracked batch and per-recipient requests]
  E --> F[Show queued, delivered/failed/unknown results]
  F --> G[Retry failed or explicitly resend expired requests]
```

Opening this dashboard never sends email. Before sending, summarize how many eligible workers will receive mail and what makes a record eligible. Do not include workers with no missing clock-out or an active correction request. Show batch-level and per-recipient status, retries, and provider IDs to authorized admins. Repeated clicks must not duplicate active requests.

### 5.4 Review correction

```mermaid
flowchart LR
  A[Correction pending queue] --> B[Open original and self-reported values]
  B --> C[Review explanation and audit history]
  C --> D{Decision}
  D -- Approve --> E[Approve corrected attendance; recalculate using saved schedule snapshot]
  D -- Reject --> F[Enter required reason]
  E --> G[Notify worker and update eligible payroll if period is open]
  F --> H[Notify worker; retain original values]
```

If the payroll period is locked, an approved correction must follow the explicit audited adjustment path. Do not silently edit a locked total.

### 5.5 Configure site, schedule and wages

Use separate, clearly named settings areas. Each edit shows the current value, proposed value, effective date, and impact on future work. Validate before save and summarize the saved version. Require an explicit confirmation for changes that affect attendance acceptance or pay. Past records use the schedule/rate snapshot applicable to their work date; do not suggest that a new setting rewrites history.

- **Site:** coordinates, geofence radius, maximum GPS accuracy.
- **Schedule:** start/end, unpaid breaks, payable duration, minimum-hours threshold; reject end times at or before start because overnight shifts are unsupported.
- **Wages:** Builder/Laborer daily wage, optional worker override, currency in whole Rupiah, effective date.
- **Worker category change:** admin-only, effective-dated, audited; explain historical payroll is preserved.

### 5.6 Weekly payroll and lock

```mermaid
flowchart TD
  A[Weekly Payroll] --> B[Choose Monday-Sunday period in site timezone]
  B --> C[Review totals, categories, hours, wages and exceptions]
  C --> D[Open worker/day detail]
  C --> E[Export report]
  C --> F{Lock period?}
  F -- No --> C
  F -- Yes --> G[Review pending/missing exceptions and confirm lock]
  G --> H[Lock period and audit]
  H --> I[Post-lock changes use audited adjustment]
```

Separate active registered worker count from unique workers who attended. Show Builder and Laborer totals plus combined totals. Explain pending, forgotten, rejected, and in-progress attendance is excluded. Keep counted payable hours and actual elapsed hours visibly distinct; below-minimum hours remain proportionally payable under the stated policy.

## 6. Shared states and feedback

Every data-backed view should have defined loading, empty, error, and stale/offline behavior:

- **Loading:** preserve the page structure and identify the section being loaded.
- **Empty:** explain that there are no items and what event will populate the list; do not present an empty table without context.
- **Error:** state what failed and provide a retry or recovery action. Keep unrelated form input intact.
- **Success:** confirm the result and resulting status. Do not equate request acceptance with email delivery or payroll finalization.
- **Duplicate/slow request:** prevent duplicate records and show whether the original request is still being processed.
- **Session expiry:** explain that sign-in is required and return the user to their intended safe destination after authentication.
- **Permission denied:** explain how to enable camera/location permission or how to retry; do not trap the worker in a dead end.
- **No network:** do not queue attendance locally as if it were accepted. Keep the user informed that the server has not received it and offer a retry when connected.

Use accessible labels, logical heading/focus order, keyboard operation, visible focus, and announced status/errors. Keep normal text contrast at least 4.5:1. Respect reduced motion and text enlargement. Interactive controls should be large enough for reliable touch use, with visible labels and feedback.

## 7. Status language

Prefer a human-readable label with a short explanation. Keep database state names out of worker-facing copy.

| User-facing label | Meaning / next step |
|---|---|
| Confirm your email | Account exists but email confirmation is outstanding |
| Registration pending | Admin review is required; attendance is unavailable |
| Active | Approved worker account may submit eligible attendance |
| In progress | One event is recorded; the other event can still be submitted |
| Needs correction | Both events exist but their timestamps are out of order; admin correction is required |
| Absent | Neither event exists after the admin updates the day |
| Pending review | Submitted and awaiting admin decision; not yet payroll eligible |
| Approved | Admin approved; eligible for payroll subject to period rules |
| Rejected | Not approved; show the decision reason when available |
| Missing clock-out | A clock-in has no clock-out after the configured grace; correction is available by admin email |
| Correction pending | Worker submitted a self-reported clock-out; admin review is required |
| Period locked | Totals are frozen; changes require an audited adjustment |

## 8. UX decisions and open points

### Decisions derived directly from requirements

- Worker registration never collects Builder/Laborer; admin approval requires the category.
- Workers see account state before attendance controls; only active approved workers can submit.
- Clock events use live camera and browser GPS; there is no gallery upload path.
- Attendance is pending review before approval and payroll eligibility.
- A missing-attendance email is an explicit admin action, never a side effect of viewing the dashboard.
- Corrections are self-reported, single-use-link submissions, reviewed by an admin, and retain original values.
- Weekly payroll is Monday–Sunday in the configured site timezone; locked payroll changes require adjustments.

### Proposed interaction defaults (confirm during implementation)

- Show one primary attendance CTA based on the worker’s current state.
- Confirm before sending the correction email batch and before locking a payroll period.
- Keep filters and scroll position when returning from a queue detail.
- Use a responsive worker-first layout; admins may use a denser desktop layout while retaining usable small-screen access.
- Do not make offline attendance appear queued or accepted; retry only after connectivity returns.

### Product decisions still needing confirmation

These are not settled by the spec; the UI should not invent policy:

1. Exact rejection reason requirements for worker registration (the spec says “where appropriate”).
2. Whether a worker may request a new correction email after a token expires and who can initiate that resend.
3. Whether admins can edit an already-submitted attendance record outside the correction workflow; current requirement only defines approval/rejection and audited corrections.
4. Photo and personal-data retention durations and how they are communicated to workers.
5. The final values for proposed defaults (geofence, accuracy, schedule, grace period, token expiry) before the site begins operation.

## 9. UX review checklist for implementation

- Registration contains no worker-category control; admin approval cannot complete without a category.
- Pending, rejected, inactive, and deleted workers cannot submit attendance by UI or direct request.
- Camera/GPS permission denial, unavailable device, low accuracy, outside-geofence, duplicate submission, and slow-network outcomes provide actionable messages.
- Invalid attempts do not appear as approved or payroll eligible.
- Every review decision explains the resulting state and records a reason when required.
- Correction email batches and per-recipient delivery state are distinguishable from correction submission and approval.
- Weekly totals communicate their timezone, date range, counted-hours formula outcome, and exclusions.
- Forms provide labels, inline errors, linked error summaries on failed submission, visible focus, and screen-reader announcements.
- Core flows work with keyboard, small screens, text enlargement, and reduced motion.
