"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";

export type AttendanceReviewState = { success: string } | { error: string } | null;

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
