"use client";

import { useActionState } from "react";
import { manageAdminWorker, type AdminWorkerActionResult } from "@/app/actions/admin-workers";

async function submit(_state: AdminWorkerActionResult | null, formData: FormData) {
  return manageAdminWorker(formData);
}

type Props = {
  workerId: string;
  status: string;
  workerType: string | null;
  today: string;
};

export function WorkerManagementForm({ workerId, status, workerType, today }: Props) {
  const [state, action, pending] = useActionState(submit, null);
  if (status === "deleted") return <p className="worker-management-note">Soft-deleted. Attendance access is blocked.</p>;
  const category = workerType === "builder" ? "Builder" : workerType === "laborer" ? "Laborer" : "Unassigned";
  const nextEffectiveDate = new Date(`${today}T00:00:00.000Z`);
  nextEffectiveDate.setUTCDate(nextEffectiveDate.getUTCDate() + 1);

  return <form action={action} className="worker-management-form">
    <input type="hidden" name="workerId" value={workerId} />
    <label className="form-field"><span>Worker action</span><select name="action" defaultValue={status === "active" ? "deactivate" : status === "deactivated" ? "activate" : "soft_delete"}>
      {status === "active" && <option value="deactivate">Deactivate</option>}
      {status === "deactivated" && <option value="activate">Reactivate</option>}
      {status === "active" && <option value="change_category">Change category</option>}
      <option value="soft_delete">Soft-delete access</option>
    </select></label>
    <label className="form-field"><span>New category (for category change)</span><select name="workerType" defaultValue={workerType ?? ""}>
      <option value="">Choose category</option><option value="builder">Builder</option><option value="laborer">Laborer</option>
    </select></label>
    <label className="form-field"><span>Effective date (for category change)</span><input name="effectiveFrom" type="date" defaultValue={nextEffectiveDate.toISOString().slice(0, 10)} /></label>
    <label className="form-field"><span>Reason</span><input name="reason" required maxLength={2000} /></label>
    <label className="settings-confirm"><input type="checkbox" name="confirmAction" value="yes" required />I confirm this change for {category.toLowerCase()} account access.</label>
    <button className="button button-secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Apply worker change"}</button>
    {state && <p className={`auth-feedback ${state.success ? "auth-success" : "auth-error"}`} role={state.success ? "status" : "alert"}>{state.success ? state.message : state.error}</p>}
  </form>;
}
