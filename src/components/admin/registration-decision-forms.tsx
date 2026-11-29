"use client";

import { useActionState, useEffect, useState, type FormEvent } from "react";
import {
  decideWorkerRegistration,
  type AdminWorkerActionResult,
} from "@/app/actions/admin-workers";
import { FieldError } from "@/components/ui/field-error";

type Props = { workerId: string; onSuccess: (workerId: string) => void };
type ActionState = AdminWorkerActionResult | null;

type SubmitDecision = (_state: ActionState, formData: FormData) => Promise<AdminWorkerActionResult>;

export function RegistrationDecisionForms({ workerId, onSuccess }: Props) {
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const [feedback, setFeedback] = useState<AdminWorkerActionResult | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const submitDecision: SubmitDecision = async (_state, formData) => {
    const result = await decideWorkerRegistration(formData);
    setFeedback(result);
    return result;
  };
  const [, approve, approving] = useActionState(submitDecision, null);
  const [, reject, rejecting] = useActionState(submitDecision, null);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => {
      setFeedback(null);
      if (feedback.success) {
        setDecision(null);
        onSuccess(workerId);
      }
    }, 5_000);
    return () => window.clearTimeout(timeout);
  }, [feedback, onSuccess, workerId]);

  function closeDecision() {
    setFeedback(null);
    setFieldError(null);
    setDecision(null);
  }

  function validateApproval(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const workerType = new FormData(form).get("workerType");
    if (workerType !== "builder" && workerType !== "laborer") {
      event.preventDefault();
      setFieldError("Choose a worker category.");
      requestAnimationFrame(() => form.querySelector<HTMLSelectElement>("select")?.focus());
      return;
    }
    setFieldError(null);
  }

  function validateRejection(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const reason = new FormData(form).get("rejectionReason");
    if (typeof reason !== "string" || reason.trim().length === 0) {
      event.preventDefault();
      setFieldError("Enter a rejection reason.");
      requestAnimationFrame(() => form.querySelector<HTMLTextAreaElement>("textarea")?.focus());
      return;
    }
    setFieldError(null);
  }

  const feedbackNotice = feedback && <p className={`auth-feedback ${feedback.success ? "auth-success" : "auth-error"}`} role={feedback.success ? "status" : "alert"}>
    {feedback.success ? feedback.message : feedback.error}
  </p>;

  return (
    <div className="registration-actions">
      {!decision ? <div className="registration-decision-choices" aria-label="Choose a registration decision">
        <button className="button button-primary" type="button" onClick={() => setDecision("approve")}>Approve</button>
        <button className="button button-secondary" type="button" onClick={() => setDecision("reject")}>Reject</button>
      </div> : decision === "approve" ? <form action={approve} className="registration-approve-form" noValidate onSubmit={validateApproval}>
        <input type="hidden" name="workerId" value={workerId} />
        <input type="hidden" name="decision" value="approve" />
        <div className="registration-decision-heading">
          <p className="registration-decision-prompt">Choose a category to approve this worker.</p>
          <button className="registration-decision-close" type="button" aria-label="Close approval details" onClick={closeDecision}>
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /></svg>
          </button>
        </div>
        {feedbackNotice}
        <label className="form-field">
          <span>Worker category</span>
          <select name="workerType" defaultValue="" required aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? `worker-category-error-${workerId}` : undefined} onChange={() => setFieldError(null)}>
            <option value="" disabled>Choose category</option>
            <option value="builder">Builder</option>
            <option value="laborer">Laborer</option>
          </select>
          {fieldError && <FieldError id={`worker-category-error-${workerId}`} message={fieldError} />}
        </label>
        <button className="button button-primary" type="submit" disabled={approving}>
          {approving ? "Approving…" : "Approve worker"}
        </button>
      </form> : <form action={reject} className="registration-reject-form" noValidate onSubmit={validateRejection}>
        <input type="hidden" name="workerId" value={workerId} />
        <input type="hidden" name="decision" value="reject" />
        <div className="registration-decision-heading">
          <p className="registration-decision-prompt">Add a reason before rejecting this registration.</p>
          <button className="registration-decision-close" type="button" aria-label="Close rejection details" onClick={closeDecision}>
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /></svg>
          </button>
        </div>
        {feedbackNotice}
        <label className="form-field">
          <span>Rejection reason</span>
          <textarea name="rejectionReason" required maxLength={2000} rows={2} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? `rejection-reason-error-${workerId}` : undefined} onChange={() => setFieldError(null)} />
          {fieldError && <FieldError id={`rejection-reason-error-${workerId}`} message={fieldError} />}
        </label>
        <button className="button button-secondary" type="submit" disabled={rejecting}>
          {rejecting ? "Rejecting…" : "Reject registration"}
        </button>
      </form>}
    </div>
  );
}
