"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";

type Clock = "clock_in" | "clock_out";
type PendingKeys = { id: string; in_pending: boolean; out_pending: boolean };
type PendingRow = PendingKeys & {
  worker_id: string;
  full_name: string;
  work_date: string;
  work_timezone: string;
  clock_in_at: string | null;
  clock_out_at: string | null;
  evidence: { event_kind: Clock; photo_object_key: string }[];
};

export async function loadPendingAttendance(page: number) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) return { error: "Choose a valid page." };
  try {
    const { client } = await requireAdmin();
    const { data, error } = await client.rpc("admin_pending_clock_review", { p_page: page });
    if (error || !data) return { error: "Pending attendance could not be loaded." };
    const result = data as { page: number; pageCount: number; totalClocks: number; rows: PendingRow[] };
    const rows = await Promise.all(result.rows.map(async ({ evidence, ...row }) => ({
      ...row,
      evidence: await Promise.all(evidence.map(async ({ event_kind, photo_object_key }) => {
        const { data: signed, error: signingError } = await client.storage
          .from("attendance-evidence").createSignedUrl(photo_object_key, 300);
        if (signingError || !signed?.signedUrl) throw new Error("Could not open attendance evidence.");
        return { clock: event_kind, url: signed.signedUrl };
      })),
    })));
    return { page: { ...result, rows } };
  } catch {
    return { error: "Pending attendance could not be loaded. Refresh and try again." };
  }
}

export async function selectAllPendingAttendance() {
  try {
    const { client } = await requireAdmin();
    const keys = new Set<string>();
    let pageCount = 1;
    for (let page = 1; page <= pageCount; page++) {
      const { data, error } = await client.rpc("admin_pending_clock_review", { p_page: page });
      if (error || !data) return { error: "The pending selection could not be loaded." };
      const result = data as { pageCount: number; rows: PendingRow[] };
      // Older database versions include clocks without evidence in keys-only results.
      pageCount = Math.min(page === 1 ? result.pageCount : pageCount, result.pageCount);
      for (const row of result.rows) {
        if (row.in_pending && row.clock_in_at && row.evidence.some((item) => item.event_kind === "clock_in")) {
          keys.add(`${row.id}/clock_in`);
        }
        if (row.out_pending && row.clock_out_at && row.evidence.some((item) => item.event_kind === "clock_out")) {
          keys.add(`${row.id}/clock_out`);
        }
      }
    }
    return { keys: [...keys] };
  } catch {
    return { error: "The pending selection could not be loaded." };
  }
}

export async function decidePendingAttendance(keys: string[], decision: "approve" | "reject", reason: string) {
  const keyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(clock_in|clock_out)$/i;
  if (!Array.isArray(keys) || !keys.length || keys.some((key) => typeof key !== "string" || !keyPattern.test(key))
    || (decision !== "approve" && decision !== "reject")) return { error: "Choose valid pending clocks." };
  if (decision === "reject" && (typeof reason !== "string" || !reason.trim() || reason.trim().length > 2000)) {
    return { error: "Enter a rejection reason of 1 to 2,000 characters." };
  }

  const succeeded: string[] = [];
  try {
    const { client } = await requireAdmin();
    const requested = [...new Set(keys)].sort();
    for (let offset = 0; offset < requested.length; offset += 100) {
      const { data, error } = await client.rpc("admin_bulk_decide_attendance_clocks", {
        p_keys: requested.slice(offset, offset + 100), p_decision: decision, p_reason: decision === "reject" ? reason.trim() : null,
      });
      if (error) break;
      succeeded.push(...((data ?? []) as { clock_key: string }[]).map((row) => row.clock_key));
    }
    if (succeeded.length) {
      revalidatePath("/admin/attendance/pending-approval/clocks");
      revalidatePath("/worker");
    }
    return { succeeded, failed: requested.length - succeeded.length };
  } catch {
    return { succeeded, error: "The decision could not be completed. Refresh the list and try again." };
  }
}
