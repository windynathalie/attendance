"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";

export type AdminWorkerActionResult =
  | { success: true; message: string }
  | { success: false; error: string };

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function decideWorkerRegistration(
  formData: FormData,
): Promise<AdminWorkerActionResult> {
  const workerId = formString(formData, "workerId").trim();
  const decision = formString(formData, "decision");
  const workerType = formString(formData, "workerType");
  const rejectionReason = formString(formData, "rejectionReason").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workerId)) {
    return { success: false, error: "Select a valid worker registration." };
  }
  if (decision === "approve" && workerType !== "builder" && workerType !== "laborer") {
    return { success: false, error: "Choose Builder or Laborer before approval." };
  }
  if (decision === "reject" && (!rejectionReason || rejectionReason.length > 2000)) {
    return { success: false, error: "Enter a rejection reason of 1 to 2,000 characters." };
  }
  if (decision !== "approve" && decision !== "reject") {
    return { success: false, error: "Choose an approval or rejection decision." };
  }

  try {
    const { client } = await requireAdmin();
    const { error } = await client.rpc("admin_decide_worker", {
      p_worker_id: workerId,
      p_decision: decision,
      p_worker_type: decision === "approve" ? workerType : null,
      p_rejection_reason: decision === "reject" ? rejectionReason : null,
    });

    if (error) {
      return { success: false, error: "This registration has changed or could not be updated. Refresh and try again." };
    }

    revalidatePath("/admin/registrations");
    revalidatePath("/admin/workers");
    return {
      success: true,
      message: decision === "approve" ? "Worker approved." : "Registration rejected.",
    };
  } catch {
    return { success: false, error: "Administrator access is required to decide registrations." };
  }
}

const workerManagementActions = new Set(["activate", "deactivate", "soft_delete", "change_category"]);

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function manageAdminWorker(formData: FormData): Promise<AdminWorkerActionResult> {
  const workerId = formString(formData, "workerId").trim();
  const action = formString(formData, "action");
  const workerType = formString(formData, "workerType");
  const effectiveFrom = formString(formData, "effectiveFrom");
  const reason = formString(formData, "reason").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workerId)) {
    return { success: false, error: "Select a valid worker." };
  }
  if (!workerManagementActions.has(action)) {
    return { success: false, error: "Choose a valid worker action." };
  }
  if (action === "change_category" && workerType !== "builder" && workerType !== "laborer") {
    return { success: false, error: "Choose Builder or Laborer for the category change." };
  }
  if (action === "change_category" && !isDateOnly(effectiveFrom)) {
    return { success: false, error: "Enter a valid effective date." };
  }
  if (!reason || reason.length > 2000) {
    return { success: false, error: "Enter a reason of 1 to 2,000 characters." };
  }

  try {
    const { client } = await requireAdmin();
    const { error } = await client.rpc("admin_manage_worker", {
      p_worker_id: workerId,
      p_action: action,
      p_worker_type: action === "change_category" ? workerType : null,
      p_effective_from: action === "change_category" ? effectiveFrom : null,
      p_reason: reason,
    });
    if (error) return { success: false, error: "This worker could not be updated. Refresh the page and try again." };

    revalidatePath("/admin/workers");
    revalidatePath("/admin/registrations");
    revalidatePath("/admin/payroll");
    revalidatePath("/worker");
    return { success: true, message: "Worker updated." };
  } catch {
    return { success: false, error: "Administrator access is required to update workers." };
  }
}
