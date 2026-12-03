import { requireAdmin } from "@/lib/auth/guards";
import { payrollAttendanceTimes, type AttendanceScanRow } from "@/lib/attendance/admin-scan";
import { calculatePayroll, parsePayrollRules } from "@/lib/payroll/report";
import { renderPayrollPdf } from "@/lib/payroll/pdf";
import { getPayrollToday } from "@/lib/payroll/today";

type ClockReviews = {
  clock_in_approved_at: string | null;
  clock_out_approved_at: string | null;
  clock_in_rejected_at: string | null;
  clock_out_rejected_at: string | null;
};

function payrollAttendanceStatus(row: AttendanceScanRow, clockIn: string | null, clockOut: string | null) {
  if (row.attendance_status === "absent" && row.assignment_status !== "submitted") return "absent";
  if (clockIn && clockOut && Date.parse(clockOut) > Date.parse(clockIn)) return "approved";
  return null;
}

export async function POST(request: Request) {
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ error: "Payroll rules must be submitted as JSON." }, { status: 415 });
  }
  const admin = await requireAdmin().catch(() => null);
  if (!admin) return Response.json({ error: "Administrator access is required." }, { status: 403 });
  const skipCorrections = new URL(request.url).searchParams.get("skipCorrections") === "true";

  let rules;
  try {
    rules = parsePayrollRules(await request.json());
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid payroll rules." }, { status: 400 });
  }

  const today = await getPayrollToday(admin.client).catch(() => null);
  if (!today) return Response.json({ error: "The payroll date limit could not be verified." }, { status: 500 });
  if (rules.endDate > today) {
    return Response.json({ error: "Payroll cannot include future dates." }, { status: 400 });
  }

  const rows: AttendanceScanRow[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await admin.client.rpc("admin_scan_attendance", {
      p_starts_on: rules.startDate,
      p_ends_on: rules.endDate,
      p_holidays: rules.days.filter((day) => !day.rule).map((day) => day.date),
      p_take_over: false,
    }).order("work_date").order("worker_name").order("worker_id").range(from, from + 499);
    if (error) {
      const invalidRange = error.code === "22023";
      return Response.json({ error: invalidRange ? error.message : "Attendance could not be loaded." }, { status: invalidRange ? 400 : 500 });
    }
    rows.push(...((data ?? []) as AttendanceScanRow[]));
    if ((data?.length ?? 0) < 500) break;
  }
  const attendance = rows.map((row) => {
    const { clockIn, clockOut } = payrollAttendanceTimes(row);
    return { row, clockIn, clockOut, status: payrollAttendanceStatus(row, clockIn, clockOut) };
  });
  if (!skipCorrections && attendance.some(({ status }) => status === null)) {
    const items = attendance.filter(({ row, status }) => status === null || row.requires_action).map(({ row }) => row);
    const dayIds = items.flatMap((row) => row.attendance_day_id && row.assignment_status !== "submitted" ? [row.attendance_day_id] : []);
    const reviews = new Map<string, ClockReviews>();
    for (let offset = 0; offset < dayIds.length; offset += 500) {
      const { data, error } = await admin.client.from("attendance_days")
        .select("id,clock_in_approved_at,clock_out_approved_at,clock_in_rejected_at,clock_out_rejected_at")
        .in("id", dayIds.slice(offset, offset + 500));
      if (error) return Response.json({ error: "Attendance approvals could not be loaded." }, { status: 500 });
      for (const day of data ?? []) reviews.set(day.id, day);
    }
    return Response.json({ items: items.map((row) => {
      const review = row.attendance_day_id ? reviews.get(row.attendance_day_id) : undefined;
      const canReviewClock = !!review && row.attendance_status === "in_progress";
      return {
        ...row,
        clock_in_approved: !!review?.clock_in_approved_at,
        clock_out_approved: !!review?.clock_out_approved_at,
        clock_in_pending: canReviewClock && !!row.clock_in_at && !review.clock_in_approved_at && !review.clock_in_rejected_at,
        clock_out_pending: canReviewClock && !!row.clock_out_at && !review.clock_out_approved_at && !review.clock_out_rejected_at,
      };
    }) }, { status: 409 });
  }

  try {
    const report = calculatePayroll(rules, attendance.map(({ row, clockIn, clockOut, status }) => ({
      workerId: row.worker_id, workerName: row.worker_name, workerType: row.worker_type,
      workDate: row.work_date, timezone: row.timezone, clockIn, clockOut,
      status: status ?? "absent",
    })));
    return new Response(Uint8Array.from(renderPayrollPdf(report)), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="payroll-${rules.startDate}-${rules.endDate}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "The payroll PDF could not be calculated from the current attendance." }, { status: 422 });
  }
}
