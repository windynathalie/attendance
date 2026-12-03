"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";
import type { AttendanceScanRow } from "@/lib/attendance/admin-scan";
import type { ReviewPage } from "@/components/admin/attendance-review-queue";

const loadError = "Submitted corrections could not be loaded.";
const pageSize = 10;
const batchSize = 200;
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC", day: "2-digit", month: "long", year: "numeric",
});

async function submittedRows() {
  const { client } = await requireAdmin();
  const rows = new Map<string, AttendanceScanRow & { assignment_id: string }>();
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await client.rpc("admin_list_pending_attendance_corrections")
      .order("work_date").order("worker_name").order("worker_id").order("assignment_id")
      .range(offset, offset + batchSize - 1);
    if (error || !data) throw new Error(loadError);
    for (const row of data as AttendanceScanRow[]) {
      if (row.assignment_id) rows.set(row.assignment_id, { ...row, assignment_id: row.assignment_id });
    }
    if (data.length < batchSize) return [...rows.values()];
  }
}

function clockTime(timestamp: string | null, timeZone: string) {
  return timestamp ? new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(timestamp)).replace(":", ".") : "Missing";
}

export async function loadSubmittedCorrections(requestedPage: number) {
  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) return { error: "Choose a valid page." };
  try {
    const submitted = await submittedRows();
    const workerIds = [...new Set(submitted.map((row) => row.worker_id))];
    const pageCount = Math.max(1, Math.ceil(workerIds.length / pageSize));
    const page = Math.min(requestedPage, pageCount);
    const visibleWorkers = new Set(workerIds.slice((page - 1) * pageSize, page * pageSize));
    const rows: ReviewPage["rows"] = submitted.filter((row) => visibleWorkers.has(row.worker_id)).map((row) => ({
      id: row.assignment_id,
      workerId: row.worker_id,
      name: row.worker_name,
      date: dateFormatter.format(new Date(`${row.work_date}T00:00:00Z`)),
      items: row.proposed_decision === "absent" ? [{ key: row.assignment_id, label: "Absent" }]
        : [{
          key: row.assignment_id, label: "Attendance correction",
          details: [
            { label: "Detail Clock In", time: clockTime(row.proposed_clock_in_at, row.timezone) },
            { label: "Detail Clock Out", time: clockTime(row.proposed_clock_out_at, row.timezone) },
          ],
        }],
    }));
    return { page: { page, pageCount, totalItems: submitted.length, rows } };
  } catch {
    return { error: loadError };
  }
}

export async function selectAllSubmittedCorrections() {
  try {
    return { keys: (await submittedRows()).map((row) => row.assignment_id) };
  } catch {
    return { error: "The pending selection could not be loaded." };
  }
}

export async function decideSubmittedCorrections(keys: string[], decision: "approve" | "reject", reason: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!Array.isArray(keys) || !keys.length || keys.some((key) => typeof key !== "string" || !uuid.test(key))
    || (decision !== "approve" && decision !== "reject")) return { error: "Choose valid pending corrections." };
  if (decision === "reject" && (typeof reason !== "string" || !reason.trim() || reason.trim().length > 2000)) {
    return { error: "Enter a rejection reason of 1 to 2,000 characters." };
  }

  const succeeded: string[] = [];
  const requested = [...new Set(keys)];
  try {
    const { client } = await requireAdmin();
    for (const key of requested) {
      const { error } = await client.rpc("admin_review_attendance_correction", {
        p_assignment_id: key, p_decision: decision, p_rejection_reason: decision === "reject" ? reason.trim() : null,
      });
      if (!error) succeeded.push(key);
    }
    return { succeeded, failed: requested.length - succeeded.length };
  } catch {
    return { succeeded, error: "The decision could not be completed. Refresh the list and try again." };
  } finally {
    if (succeeded.length) {
      revalidatePath("/admin/attendance/pending-approval/submitted-corrections");
      revalidatePath("/admin/attendance/pending-approval/clocks");
      revalidatePath("/worker");
    }
  }
}
