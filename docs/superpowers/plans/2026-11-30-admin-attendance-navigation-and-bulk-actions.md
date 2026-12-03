# Admin Attendance navigation and bulk actions

Baseline `attendance-dev` branch `dev`, including its current local attendance changes. Review the installed Next.js App Router and Server Actions guides before implementation.

## 1. Attendance menu

- Make `/admin/attendance` an admin landing page with two full-card links. Reuse `admin-area-list` and `admin-area-link` from `src/app/admin/page.tsx` for typography, padding, spacing, and interaction states.
- Add `/admin/attendance/pending-approval` and `/admin/attendance/corrections` with the existing admin shell and a return link to Attendance. Redirect the legacy `?tab=corrections` URL to the new corrections page.
- Verify both links, direct access, and mobile layout against Homepage Admin.

## 2. Attendance Pending Approval

- Reuse the Worker Directory card and Previous / Page X of Y / Next controls. Page the list by worker using stable ordering. Show that worker’s attendance dates in the card. Show the clock-in date in Indonesian and format each time as `HH.mm` in the record’s work timezone. For an entry with only clock-out, use the work date. Pair each clock with its own evidence and issue short-lived signed URLs for the visible page.
- Put a named checkbox beside each eligible clock and a mixed-state checkbox beside the page heading. Keep selections across pages. Select all captures all eligible pending clocks across the result set, with individual deselection after that. Use stable attendance-day and clock keys. Keep submitted worker correction proposals discoverable with their existing review form because their decision applies to the whole proposal.
- Place Approve and Reject below the pagination. Reuse the rejection-reason validation and show outcomes for stale or failed selections. Refresh the list after submission and keep failed items available for review or retry when still eligible.
- Extend the admin read and action layer for worker pagination, complete selectable IDs, and bulk submission. Reuse `admin_approve_attendance_clocks` for approval. Implement clock-level rejection through a Supabase migration because `admin_review_attendance` rejects the entire day. Preserve the opposite clock’s decision and evidence. Define how a rejected clock affects eligibility for correction, worker status display, and final attendance/payroll status before writing the migration. Keep admin authorization, stale-state validation, and audit behavior in the service.
- Verify cross-page selections, single-clock approve and reject, mixed selections, stale records, independent evidence links, and that whole-proposal review still works.

## 3. Attendance Correction

- Reuse `form-field` and the existing date inputs for Start Date and End Date. Show Worker List for Attendance Correction after Find Incomplete Attendance succeeds. Show date, Clock In and Clock Out status per row. Use a green check or red cross with an accessible text label for present or missing.
- Add a paginated admin scan to the service and database read layer. Reuse the existing scan rules, filter correction results before grouping, and return only the requested page of 10 worker cards with their dates. Return `page`, `pageCount`, total workers, and eligible worker and worker-date totals. Use stable worker ordering with ID as a tie-breaker. Follow Worker Directory for Previous / Page X of Y / Next, fetching on page changes, loading states, and clamping to the last valid page after a refresh. Keep the existing scan RPC available to other callers.
- Add mixed-state selection at list and worker level, plus a checkbox per eligible date. The worker checkbox covers that worker's eligible dates. For Select All, resolve the complete set of eligible worker-date keys on the server for the submitted search range, with per-date exclusions. Keep selection scoped to that search and reset it on a new scan. Return the exact selected worker and transaction counts across pages. Recheck eligibility before assigning and require the admin to review the refreshed selection if membership has changed since Select All, so new rows are never assigned silently.
- Below the results and counts, reuse the existing `datetime-local` fields for Correction Open and Correction Close. Extend the server action for Send to Selected Workers to accept explicit worker-date selections or Select All with exclusions. Reuse `admin_assign_attendance_corrections`, the existing batch limit, and per-item outcomes. Preserve the current input conversion behavior, validate the window, and keep the current admin-only resolution path for correction-ineligible entries.
- Verify that Next requests only the next 10 workers and keeps selection, one worker's dates stay together, and Select All includes off-page results. Cover empty and failed scans, page clamping, partial selection, both totals, changed eligibility, invalid windows, and partial batch outcomes.

## 4. Verification

- Run the project’s lint, type check, existing UI tests, and focused Supabase tests for clock decisions and correction eligibility. Compare the three pages with Homepage Admin and Worker Directory at desktop and narrow mobile widths. Verify keyboard navigation, checkbox labels and mixed states, disabled actions, and feedback after partial failures.
