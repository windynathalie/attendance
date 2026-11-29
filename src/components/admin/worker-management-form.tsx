"use client";

import { useActionState, useEffect, useState } from "react";
import { manageAdminWorker, type AdminWorkerActionResult } from "@/app/actions/admin-workers";
import { FieldError } from "@/components/ui/field-error";

async function submit(_state: AdminWorkerActionResult | null, formData: FormData) {
  return manageAdminWorker(formData);
}

type Props = {
  workerId: string;
  status: string;
  workerType: string | null;
  today: string;
};

type WorkerManagementAction = "deactivate" | "soft_delete" | "change_category";

export function WorkerReactivationForm({ workerId }: { workerId: string }) {
  const [state, action, pending] = useActionState(submit, null);
  const [isConfirming, setIsConfirming] = useState(false);

  if (!isConfirming) {
    return <button className="button button-secondary worker-edit-button" type="button" onClick={() => setIsConfirming(true)}>Reactivate</button>;
  }

  return <form action={action} className="worker-management-form">
    <div className="registration-decision-heading">
      <p className="registration-decision-prompt">Reactivation restores this worker’s access immediately.</p>
      <button className="registration-decision-close" type="button" aria-label="Close reactivation details" onClick={() => setIsConfirming(false)}>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /></svg>
      </button>
    </div>
    <input type="hidden" name="workerId" value={workerId} />
    <input type="hidden" name="action" value="activate" />
    <label className="form-field"><span>Reason for reactivation</span><input name="reason" required maxLength={2000} /></label>
    <label className="settings-confirm"><input type="checkbox" name="confirmAction" value="yes" required />I confirm that this worker should be reactivated.</label>
    <div className="worker-form-actions">
      <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Reactivating…" : "Confirm reactivation"}</button>
      <button className="button button-secondary" type="button" onClick={() => setIsConfirming(false)}>Cancel</button>
    </div>
    {state && <p className={`auth-feedback ${state.success ? "auth-success" : "auth-error"}`} role={state.success ? "status" : "alert"}>{state.success ? state.message : state.error}</p>}
  </form>;
}

export function WorkerManagementForm({ workerId, status, workerType, today, onSuccess }: Props & { onSuccess?: () => void }) {
  const [feedback, setFeedback] = useState<AdminWorkerActionResult | null>(null);
  const submitManagement = async (_state: AdminWorkerActionResult | null, formData: FormData) => {
    const result = await manageAdminWorker(formData);
    setFeedback(result);
    return result;
  };
  const [, action, pending] = useActionState(submitManagement, null);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedAction, setSelectedAction] = useState<WorkerManagementAction | "">("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [confirmationError, setConfirmationError] = useState<string | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => {
      setFeedback(null);
      if (feedback.success) {
        setIsEditing(false);
        setSelectedAction("");
        setReasonError(null);
        setConfirmationError(null);
        onSuccess?.();
      }
    }, 5_000);
    return () => window.clearTimeout(timeout);
  }, [feedback, onSuccess]);

  if (status === "deleted") return <p className="worker-management-note">Soft-deleted. Attendance access is blocked.</p>;
  const category = workerType === "builder" ? "Builder" : workerType === "laborer" ? "Laborer" : "Unassigned";
  const nextEffectiveDate = new Date(`${today}T00:00:00.000Z`);
  nextEffectiveDate.setUTCDate(nextEffectiveDate.getUTCDate() + 1);

  if (!isEditing) {
    return <button className="button button-secondary worker-edit-button" type="button" onClick={() => setIsEditing(true)}>Edit</button>;
  }

  return <form action={action} className="worker-management-form">
    <div className="registration-decision-heading">
      <p className="registration-decision-prompt">Choose a change for this worker.</p>
      <button className="registration-decision-close" type="button" aria-label="Close worker edit details" onClick={() => { setIsEditing(false); setSelectedAction(""); setReasonError(null); setConfirmationError(null); }}>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /></svg>
      </button>
    </div>
    {feedback && <p className={`auth-feedback ${feedback.success ? "auth-success" : "auth-error"}`} role={feedback.success ? "status" : "alert"}>{feedback.success ? feedback.message : feedback.error}</p>}
    <input type="hidden" name="workerId" value={workerId} />
    <label className="form-field"><span>Change type</span><select name="action" value={selectedAction} onChange={(event) => { setSelectedAction(event.target.value as WorkerManagementAction | ""); setReasonError(null); setConfirmationError(null); }} required>
      <option value="" disabled>Choose a change</option>
      {status === "active" && <option value="deactivate">Deactivate worker</option>}
      {status === "active" && <option value="change_category">Change category</option>}
      <option value="soft_delete">Remove access</option>
    </select></label>
    {selectedAction === "change_category" && <>
      <label className="form-field"><span>New category</span><select name="workerType" defaultValue="" required>
        <option value="" disabled>Choose category</option><option value="builder" disabled={workerType === "builder"}>Builder</option><option value="laborer" disabled={workerType === "laborer"}>Laborer</option>
      </select></label>
      <label className="form-field"><span>Effective date</span><input name="effectiveFrom" type="date" defaultValue={nextEffectiveDate.toISOString().slice(0, 10)} required /></label>
    </>}
    {selectedAction && <>
      <label className="form-field"><span>Reason</span><input name="reason" required maxLength={2000} aria-invalid={Boolean(reasonError)} aria-describedby={reasonError ? `worker-reason-error-${workerId}` : undefined} onInvalid={() => setReasonError(selectedAction === "soft_delete" ? "Enter a reason for removing access." : "Enter a reason for this change.")} onChange={() => setReasonError(null)} />{reasonError && <FieldError id={`worker-reason-error-${workerId}`} message={reasonError} />}</label>
      <label className="settings-confirm"><input type="checkbox" name="confirmAction" value="yes" required aria-invalid={Boolean(confirmationError)} aria-describedby={confirmationError ? `worker-confirm-error-${workerId}` : undefined} onInvalid={() => setConfirmationError(selectedAction === "soft_delete" ? "Confirm removal of this worker’s access." : "Confirm this change before saving.")} onChange={() => setConfirmationError(null)} />I confirm this change for the {category.toLowerCase()} worker.{confirmationError && <FieldError id={`worker-confirm-error-${workerId}`} message={confirmationError} />}</label>
      <div className="worker-form-actions">
        <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
        <button className="button button-secondary" type="button" onClick={() => { setIsEditing(false); setSelectedAction(""); setReasonError(null); setConfirmationError(null); }}>Cancel</button>
      </div>
    </>}
  </form>;
}
