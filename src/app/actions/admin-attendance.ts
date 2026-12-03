"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";
import type { AttendanceScanRow } from "@/lib/attendance/admin-scan";
import { dateInTimeZone, dateTimeFromTimeZone } from "@/lib/dates/site-local";

export type AttendanceReviewState = { success: string } | { error: string } | null;

type CorrectionWorkerPage = {
  page: number;
  pageCount: number;
  workerCount: number;
  eligibleWorkerCount: number;
  eligibleDateCount: number;
  workers: { worker_id: string; worker_name: string; dates: (AttendanceScanRow & { selectable: boolean; assignment_expired: boolean | null })[] }[];
  keys: string[];
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const correctionKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/\d{4}-\d{2}-\d{2}$/;

function validRange(start: string, end: string) {
  return datePattern.test(start) && datePattern.test(end) && start <= end;
}

async function correctionSnapshot(keys: string[]) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(keys)));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function refreshAttendance() {
  revalidatePath("/admin/attendance/pending-approval/clocks");
  revalidatePath("/admin/attendance/pending-approval/submitted-corrections");
  revalidatePath("/worker");
}

export async function scanCorrections(start: string, end: string, page: number) {
  if (!validRange(start, end) || !Number.isSafeInteger(page) || page < 1) {
    return { error: "Select a valid date range." };
  }
  try {
    const { client } = await requireAdmin();
    const { data, error } = await client.rpc("admin_correction_workers", {
      p_starts_on: start, p_ends_on: end, p_page: page,
    });
    if (error || !data) return { error: "Attendance could not be loaded. Check the date range." };
    return { page: data as CorrectionWorkerPage };
  } catch {
    return { error: "Administrator access is required." };
  }
}

export async function selectAllCorrections(start: string, end: string) {
  if (!validRange(start, end)) return { error: "Select a valid date range." };
  try {
    const { client } = await requireAdmin();
    const { data, error } = await client.rpc("admin_correction_workers", {
      p_starts_on: start, p_ends_on: end, p_page: 1, p_keys_only: true,
    });
    if (error || !data) return { error: "The correction selection could not be loaded. Try again." };
    const { keys } = data as CorrectionWorkerPage;
    return { keys, snapshot: await correctionSnapshot(keys) };
  } catch {
    return { error: "The correction selection could not be loaded. Try again." };
  }
}

export async function assignCorrections(start: string, end: string,
  selection: { keys: string[] } | { snapshot: string; excluded: string[] }, closesLocal: string, expectedTimeZone: string) {
  const keyList = selection && typeof selection === "object" && ("keys" in selection ? selection.keys : selection.excluded);
  if (!validRange(start, end) || !Array.isArray(keyList) || keyList.some((key) => typeof key !== "string" || !correctionKeyPattern.test(key))) {
    return { error: "Select attendance rows within a valid search range." };
  }

  const rows: { worker_id: string; work_date: string; status: string }[] = [];
  try {
    const { client } = await requireAdmin();
    const { data: rules, error: rulesError } = await client.rpc("admin_get_location_rules");
    const timeZone = ((rules ?? []) as { is_active: boolean; timezone: string }[]).find((rule) => rule.is_active)?.timezone;
    if (rulesError || !timeZone || timeZone !== expectedTimeZone) return { error: "The active time zone could not be confirmed. Refresh the page and try again." };
    const lastMinute = dateTimeFromTimeZone(`${closesLocal}T23:59`, timeZone);
    if (!lastMinute) return { fieldErrors: { closes: "Choose a valid correction end date." } };
    const closesAt = new Date(lastMinute.getTime() + 59_999);
    if (closesAt.getTime() <= Date.now()) return { fieldErrors: { closes: "Choose today or a later date in the site time zone." } };
    let keys = [...new Set(keyList)];
    if ("snapshot" in selection) {
      const { data, error } = await client.rpc("admin_correction_workers", {
        p_starts_on: start, p_ends_on: end, p_page: 1, p_keys_only: true,
      });
      if (error || !data) return { error: "The correction selection could not be verified. Try again." };
      const current = (data as CorrectionWorkerPage).keys;
      if (await correctionSnapshot(current) !== selection.snapshot) {
        return { changed: true, error: "Eligible attendance changed. Review the refreshed list and select the dates again." };
      }
      const excluded = new Set(keyList);
      keys = current.filter((key) => !excluded.has(key));
    }
    const items = keys.map((key) => {
      const [worker_id, work_date] = key.split("/");
      return { worker_id, work_date };
    });
    if (!items.length || items.some(({ work_date }) => work_date < start || work_date > end)) {
      return { error: "Select attendance rows within the search range." };
    }
    const today = dateInTimeZone(new Date(), timeZone);
    if (items.some(({ work_date }) => work_date >= today)) {
      return { error: "Corrections can only be sent for dates before today in the site time zone." };
    }
    const batchSize = 500;
    for (let offset = 0; offset < items.length; offset += batchSize) {
      const { data, error } = await client.rpc("admin_assign_attendance_corrections", {
        p_items: items.slice(offset, offset + batchSize), p_opens_at: new Date().toISOString(), p_closes_at: closesAt.toISOString(),
      });
      if (error) {
        if (rows.length) refreshAttendance();
        return { rows, error: "Some requests could not be assigned. Refresh the list before retrying." };
      }
      rows.push(...(data ?? []));
    }
    refreshAttendance();
    return { rows };
  } catch {
    if (rows.length) refreshAttendance();
    return { rows, error: "The correction request could not be completed. Refresh the list before retrying." };
  }
}

function recordedClockTime(value: string | null, timeZone: string) {
  if (!value) return null;
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(new Date(value));
  const fraction = value.match(/\.(\d+)/)?.[1] ?? "";
  return `${time}.${fraction.padEnd(6, "0")}`;
}

export async function resolveAttendance(formData: FormData) {
  const worker = formData.get("workerId");
  const date = formData.get("workDate");
  const decision = formData.get("decision");
  const clockIn = formData.get("clockIn");
  const clockOut = formData.get("clockOut");
  const manualTime = (value: FormDataEntryValue | null) =>
    typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? `${value}:00.000000` : null;
  let clockInLocal = manualTime(clockIn);
  let clockOutLocal = manualTime(clockOut);
  const invalidTimes = "Enter both times in order, or choose Absent.";

  if (typeof worker !== "string" || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || (decision !== "absent" && (decision !== "present" || (clockIn !== null && !clockInLocal) || (clockOut !== null && !clockOutLocal)))) {
    return { error: invalidTimes };
  }

  try {
    const { client } = await requireAdmin();
    if (decision === "present" && (clockIn === null || clockOut === null)) {
      const { data: day, error } = await client.from("attendance_days")
        .select("clock_in_at,clock_out_at,clock_in_approved_at,clock_out_approved_at,work_timezone")
        .eq("worker_id", worker).eq("work_date", date).maybeSingle();
      if (error) return { error: "The approved attendance times could not be loaded." };
      if (clockIn === null && day?.clock_in_approved_at) clockInLocal = recordedClockTime(day.clock_in_at, day.work_timezone);
      if (clockOut === null && day?.clock_out_approved_at) clockOutLocal = recordedClockTime(day.clock_out_at, day.work_timezone);
    }
    if (decision === "present" && (!clockInLocal || !clockOutLocal || clockInLocal >= clockOutLocal)) {
      return { error: invalidTimes };
    }
    const { error } = await client.rpc("admin_resolve_attendance", {
      p_worker_id: worker, p_work_date: date, p_decision: decision,
      p_clock_in_local: decision === "present" ? clockInLocal : null,
      p_clock_out_local: decision === "present" ? clockOutLocal : null,
    });
    if (error) return { error: "The correction could not be saved. Check the times and refresh if the record changed." };
    refreshAttendance();
    return { success: "Correction saved." };
  } catch {
    return { error: "Administrator access is required." };
  }
}

export async function reviewAttendance(_state: AttendanceReviewState, formData: FormData): Promise<AttendanceReviewState> {
  const assignmentId = formData.get("assignmentId");
  const id = assignmentId ?? formData.get("attendanceDayId");
  const decision = formData.get("decision");
  const reason = formData.get("rejectionReason");
  const clock = formData.get("clock") ?? "both";
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) || (decision !== "approve" && decision !== "reject")) {
    return { error: "Choose a valid attendance decision." };
  }
  if (decision === "reject" && (typeof reason !== "string" || reason.trim().length < 1 || reason.trim().length > 2000)) {
    return { error: "Enter a rejection reason of 1 to 2,000 characters." };
  }
  if (clock !== "clock_in" && clock !== "clock_out" && clock !== "both") return { error: "Choose a clock to approve." };

  try {
    const { client } = await requireAdmin();
    const args = { p_decision: decision, p_rejection_reason: decision === "reject" && typeof reason === "string" ? reason.trim() : null };
    const { error } = assignmentId
      ? await client.rpc("admin_review_attendance_correction", { ...args, p_assignment_id: id })
      : decision === "approve"
        ? await client.rpc("admin_approve_attendance_clocks", { p_clock: clock, p_attendance_day_id: id })
        : await client.rpc("admin_review_attendance", { ...args, p_attendance_day_id: id });
    if (error) return { error: "This attendance changed or could not be reviewed. Refresh and try again." };
    refreshAttendance();
    return { success: decision === "reject" ? "Attendance rejected." : clock === "clock_in" ? "Clock-in approved." : clock === "clock_out" ? "Clock-out approved." : "Attendance approved." };
  } catch {
    return { error: "Administrator access is required to review attendance." };
  }
}
