"use client";

import { useActionState } from "react";
import { reviewAttendance, type AttendanceReviewState } from "@/app/actions/admin-attendance";

async function runReview(state: AttendanceReviewState, formData: FormData) {
  return reviewAttendance(state, formData);
}

export function AttendanceReviewForm({ attendanceDayId, assignmentId, clockIn = false, clockOut = false, canReject = true }: {
  attendanceDayId?: string; assignmentId?: string; clockIn?: boolean; clockOut?: boolean; canReject?: boolean;
}) {
  const [approveState, approve, approving] = useActionState(runReview, null);
  const [rejectState, reject, rejecting] = useActionState(runReview, null);
  return <div className="review-actions">
    <form action={approve}>
      <input type="hidden" name={assignmentId ? "assignmentId" : "attendanceDayId"} value={assignmentId ?? attendanceDayId} />
      <input type="hidden" name="decision" value="approve" />
      {assignmentId && <button className="button button-primary" type="submit" disabled={approving}>Approve correction</button>}
      {clockIn && <button className="button button-primary" type="submit" name="clock" value="clock_in" disabled={approving}>Approve clock-in</button>}
      {clockOut && <button className="button button-primary" type="submit" name="clock" value="clock_out" disabled={approving}>Approve clock-out</button>}
      {clockIn && clockOut && <button className="button button-primary" type="submit" name="clock" value="both" disabled={approving}>Approve both</button>}
      {approveState && <p className={`auth-feedback ${"success" in approveState ? "auth-success" : "auth-error"}`} role="status">{"success" in approveState ? approveState.success : approveState.error}</p>}
    </form>
    {canReject && <form action={reject}>
      <input type="hidden" name={assignmentId ? "assignmentId" : "attendanceDayId"} value={assignmentId ?? attendanceDayId} />
      <input type="hidden" name="decision" value="reject" />
      <label className="form-field"><span>Reason to reject</span><textarea name="rejectionReason" required maxLength={2000} rows={2} /></label>
      <button className="button button-secondary" type="submit" disabled={rejecting}>{rejecting ? "Rejecting…" : "Reject"}</button>
      {rejectState && <p className={`auth-feedback ${"success" in rejectState ? "auth-success" : "auth-error"}`} role="status">{"success" in rejectState ? rejectState.success : rejectState.error}</p>}
    </form>}
  </div>;
}
