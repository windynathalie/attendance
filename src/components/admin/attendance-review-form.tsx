"use client";

import { useActionState } from "react";
import { reviewAttendance, type AttendanceReviewState } from "@/app/actions/admin-attendance";

async function runReview(state: AttendanceReviewState, formData: FormData) {
  return reviewAttendance(state, formData);
}

export function AttendanceReviewForm({ attendanceDayId }: { attendanceDayId: string }) {
  const [approveState, approve, approving] = useActionState(runReview, null);
  const [rejectState, reject, rejecting] = useActionState(runReview, null);
  return <div className="review-actions">
    <form action={approve}>
      <input type="hidden" name="attendanceDayId" value={attendanceDayId} />
      <input type="hidden" name="decision" value="approve" />
      <button className="button button-primary" type="submit" disabled={approving}>{approving ? "Approving…" : "Approve"}</button>
      {approveState && <p className={`auth-feedback ${"success" in approveState ? "auth-success" : "auth-error"}`} role="status">{"success" in approveState ? approveState.success : approveState.error}</p>}
    </form>
    <form action={reject}>
      <input type="hidden" name="attendanceDayId" value={attendanceDayId} />
      <input type="hidden" name="decision" value="reject" />
      <label className="form-field"><span>Reason to reject</span><textarea name="rejectionReason" required maxLength={2000} rows={2} /></label>
      <button className="button button-secondary" type="submit" disabled={rejecting}>{rejecting ? "Rejecting…" : "Reject"}</button>
      {rejectState && <p className={`auth-feedback ${"success" in rejectState ? "auth-success" : "auth-error"}`} role="status">{"success" in rejectState ? rejectState.success : rejectState.error}</p>}
    </form>
  </div>;
}
