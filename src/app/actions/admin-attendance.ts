"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";

export type AttendanceReviewState = { success: string } | { error: string } | null;
export type AdminAttendanceState = { success: string } | { error: string } | null;

export async function updateAttendanceAbsences(_state: AdminAttendanceState, formData: FormData): Promise<AdminAttendanceState> {
  const workDate = formData.get("workDate");
  if (typeof workDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(workDate) || Number.isNaN(Date.parse(`${workDate}T00:00:00Z`))) {
    return { error: "Choose a valid work date." };
  }
  try {
    const { client } = await requireAdmin();
    const { data, error } = await client.rpc("admin_update_attendance_absences", { p_work_date: workDate });
    if (error) return { error: "Attendance could not be updated. Check site, schedule, and wage settings for this date." };
    revalidatePath("/admin/attendance");
    revalidatePath("/worker");
    return { success: `${data ?? 0} absence record(s) added for ${workDate}.` };
  } catch {
    return { error: "Administrator access is required to update attendance." };
  }
}

export async function correctAttendanceTimes(_state: AdminAttendanceState, formData: FormData): Promise<AdminAttendanceState> {
  const attendanceDayId = formData.get("attendanceDayId");
  const clockIn = formData.get("clockIn");
  const clockOut = formData.get("clockOut");
  const reason = formData.get("reason");
  const localDateTime = (value: FormDataEntryValue | null): value is string =>
    typeof value === "string" && (value === "" || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value));

  if (typeof attendanceDayId !== "string" || !/^[0-9a-f-]{36}$/i.test(attendanceDayId)
    || !localDateTime(clockIn) || !localDateTime(clockOut) || (!clockIn && !clockOut)
    || typeof reason !== "string" || reason.trim().length < 1 || reason.trim().length > 2000) {
    return { error: "Enter at least one valid attendance time and a correction reason." };
  }
  try {
    const { client } = await requireAdmin();
    const { data, error } = await client.rpc("admin_correct_attendance_times", {
      p_attendance_day_id: attendanceDayId,
      p_clock_in_local: clockIn || null,
      p_clock_out_local: clockOut || null,
      p_reason: reason.trim(),
    });
    if (error) return { error: "The times could not be corrected. Check that they are on the work date and are not already in payroll." };
    revalidatePath("/admin/attendance");
    revalidatePath("/worker");
    revalidatePath("/admin/payroll");
    return { success: `Attendance times corrected. Status: ${data}.` };
  } catch {
    return { error: "Administrator access is required to correct attendance." };
  }
}

export async function reviewAttendance(_state: AttendanceReviewState, formData: FormData): Promise<AttendanceReviewState> {
  const id = formData.get("attendanceDayId");
  const decision = formData.get("decision");
  const reason = formData.get("rejectionReason");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) || (decision !== "approve" && decision !== "reject")) {
    return { error: "Choose a valid attendance decision." };
  }
  if (decision === "reject" && (typeof reason !== "string" || reason.trim().length < 1 || reason.trim().length > 2000)) {
    return { error: "Enter a rejection reason of 1 to 2,000 characters." };
  }
  try {
    const { client } = await requireAdmin();
    const { error } = await client.rpc("admin_review_attendance", {
      p_attendance_day_id: id,
      p_decision: decision,
      p_rejection_reason: decision === "reject" && typeof reason === "string" ? reason.trim() : null,
    });
    if (error) return { error: "This attendance changed or could not be reviewed. Refresh and try again." };
    revalidatePath("/admin/attendance");
    revalidatePath("/worker");
    return { success: decision === "approve" ? "Attendance approved." : "Attendance rejected." };
  } catch {
    return { error: "Administrator access is required to review attendance." };
  }
}
