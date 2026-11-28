"use client";

import { useActionState } from "react";
import {
  decideWorkerRegistration,
  type AdminWorkerActionResult,
} from "@/app/actions/admin-workers";

type Props = { workerId: string };
type ActionState = AdminWorkerActionResult | null;

async function submitDecision(_state: ActionState, formData: FormData) {
  return decideWorkerRegistration(formData);
}

function Feedback({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <p className={`auth-feedback ${state.success ? "auth-success" : "auth-error"}`} role={state.success ? "status" : "alert"}>
      {state.success ? state.message : state.error}
    </p>
  );
}

export function RegistrationDecisionForms({ workerId }: Props) {
  const [approvalState, approve, approving] = useActionState(submitDecision, null);
  const [rejectionState, reject, rejecting] = useActionState(submitDecision, null);

  return (
    <div className="registration-actions">
      <form action={approve} className="registration-approve-form">
        <input type="hidden" name="workerId" value={workerId} />
        <input type="hidden" name="decision" value="approve" />
        <label className="form-field">
          <span>Worker category</span>
          <select name="workerType" defaultValue="" required>
            <option value="" disabled>Choose category</option>
            <option value="builder">Builder</option>
            <option value="laborer">Laborer</option>
          </select>
        </label>
        <button className="button button-primary" type="submit" disabled={approving}>
          {approving ? "Approving…" : "Approve worker"}
        </button>
        <Feedback state={approvalState} />
      </form>

      <form action={reject} className="registration-reject-form">
        <input type="hidden" name="workerId" value={workerId} />
        <input type="hidden" name="decision" value="reject" />
        <label className="form-field">
          <span>Rejection reason</span>
          <textarea name="rejectionReason" required maxLength={2000} rows={2} />
        </label>
        <button className="button button-secondary" type="submit" disabled={rejecting}>
          {rejecting ? "Rejecting…" : "Reject registration"}
        </button>
        <Feedback state={rejectionState} />
      </form>
    </div>
  );
}
