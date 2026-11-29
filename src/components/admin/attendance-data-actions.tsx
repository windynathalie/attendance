"use client";

import { useActionState } from "react";
import { correctAttendanceTimes, updateAttendanceAbsences, type AdminAttendanceState } from "@/app/actions/admin-attendance";

export function UpdateAttendanceAbsencesForm({ workDate }: { workDate: string }) {
  const [state, action, pending] = useActionState<AdminAttendanceState, FormData>(updateAttendanceAbsences, null);

  return (
    <form action={action} className="attendance-data-update-form">
      <label className="form-field">
        <span>Work date to update</span>
        <input name="workDate" type="date" defaultValue={workDate} required />
      </label>
      <button className="button button-secondary" type="submit" disabled={pending}>
        {pending ? "Updating…" : "Update data · mark absences"}
      </button>
      {state && <p className={`auth-feedback ${"success" in state ? "auth-success" : "auth-error"}`} role={"success" in state ? "status" : "alert"}>
        {"success" in state ? state.success : state.error}
      </p>}
    </form>
  );
}

type AttendanceTimes = {
  attendanceDayId: string;
  clockIn: string;
  clockOut: string;
};

export function AttendanceTimesCorrectionForm({ attendanceDayId, clockIn, clockOut }: AttendanceTimes) {
  const [state, action, pending] = useActionState<AdminAttendanceState, FormData>(correctAttendanceTimes, null);

  return (
    <form action={action} className="attendance-time-correction-form">
      <input type="hidden" name="attendanceDayId" value={attendanceDayId} />
      <h3>Correct attendance times</h3>
      <div className="attendance-correction-fields">
        <label className="form-field">
          <span>Clock In</span>
          <input name="clockIn" type="datetime-local" defaultValue={clockIn} />
        </label>
        <label className="form-field">
          <span>Clock Out</span>
          <input name="clockOut" type="datetime-local" defaultValue={clockOut} />
        </label>
      </div>
      <label className="form-field">
        <span>Correction reason</span>
        <textarea name="reason" maxLength={2000} required />
      </label>
      <button className="button button-secondary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save corrected times"}
      </button>
      {state && <p className={`auth-feedback ${"success" in state ? "auth-success" : "auth-error"}`} role={"success" in state ? "status" : "alert"}>
        {"success" in state ? state.success : state.error}
      </p>}
    </form>
  );
}
