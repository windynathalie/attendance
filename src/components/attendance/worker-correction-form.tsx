"use client";

import { useActionState, useId, useState } from "react";
import { submitWorkerCorrection } from "@/app/actions/attendance";
import { AttendanceWorkerToggle } from "@/components/admin/attendance-worker-toggle";
import { PayrollTimeField } from "@/components/admin/payroll-time-field";
import { FieldError } from "@/components/ui/field-error";

const timePattern = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

export type WorkerCorrection = {
  id: string;
  work_date: string;
  timezone: string;
  clock_in_at: string | null;
  clock_out_at: string | null;
  opens_at: string;
  closes_at: string;
  status: string;
  proposed_decision: "present" | "absent" | null;
  proposed_clock_in_at: string | null;
  proposed_clock_out_at: string | null;
  rejection_reason: string | null;
};

function localTime(value: string | null, timeZone: string) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

export function WorkerCorrectionCard({ correction, now, dateLabel }: { correction: WorkerCorrection; now: string; dateLabel: string }) {
  const [expanded, setExpanded] = useState(false);
  const contentId = `worker-correction-${correction.id}`;

  return <li className="registration-card worker-directory-card pending-attendance-card worker-correction-card">
    <div className="registration-identity correction-worker-heading">
      <h3><AttendanceWorkerToggle name={dateLabel} expanded={expanded} controls={contentId}
        onToggle={() => setExpanded((previous) => !previous)} /></h3>
    </div>
    <div id={contentId} hidden={!expanded}>
      <div className="pending-attendance-day">
        <WorkerCorrectionForm key={correction.status} correction={correction} now={now} />
      </div>
    </div>
  </li>;
}

function WorkerCorrectionForm({ correction, now }: { correction: WorkerCorrection; now: string }) {
  const [state, action, pending] = useActionState(submitWorkerCorrection, {});
  const decisionId = useId();
  const [decision, setDecision] = useState<string>(correction.proposed_decision ?? "");
  const [clockIn, setClockIn] = useState(() => localTime(correction.proposed_clock_in_at ?? correction.clock_in_at, correction.timezone));
  const [clockOut, setClockOut] = useState(() => localTime(correction.proposed_clock_out_at ?? correction.clock_out_at, correction.timezone));
  const validClockIn = timePattern.test(clockIn);
  const validClockOut = timePattern.test(clockOut);
  const errors = {
    decision: !decision ? state.fieldErrors?.decision : undefined,
    clockIn: !validClockIn ? state.fieldErrors?.clockIn : undefined,
    clockOut: state.fieldErrors?.clockOut && (validClockOut
      ? validClockIn && clockOut <= clockIn ? "Clock-out must be later than clock-in." : undefined
      : state.fieldErrors.clockOut),
  };
  const canRevise = correction.status === "assigned" || correction.status === "rejected";
  const opensLater = canRevise && Date.parse(now) < Date.parse(correction.opens_at);
  const expired = correction.status === "expired" || (canRevise && Date.parse(now) >= Date.parse(correction.closes_at));
  const awaitingApproval = correction.status === "submitted" || Boolean(state.success);
  const canSubmit = canRevise && !opensLater && !expired && !awaitingApproval;
  const statusLabel = awaitingApproval ? "Pending approval" : expired ? "Expired" : opensLater ? "Scheduled"
    : correction.status === "rejected" ? "Rejected" : "Awaiting correction";
  const formatDateTime = (date: string) => {
    const instant = new Date(date);
    const day = instant.toLocaleDateString("en-GB", {
      timeZone: correction.timezone,
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
    return `${day}, ${localTime(date, correction.timezone)}`;
  };

  return <>
    <p role="status"><strong>Status:</strong> {statusLabel}</p>
    {awaitingApproval ? <p>Your site administrator will review this correction.</p> : <>
      {opensLater && <p>Opens {formatDateTime(correction.opens_at)} ({correction.timezone})</p>}
      {expired ? <p>The correction period has ended. Contact your site administrator for help.</p>
        : <p>Submit by {formatDateTime(correction.closes_at)} ({correction.timezone})</p>}
    </>}
    {correction.rejection_reason && <p>Review note: {correction.rejection_reason}</p>}
    {canSubmit && <form action={action} noValidate aria-busy={pending}>
      <input type="hidden" name="assignmentId" value={correction.id} />
      <div className="form-field">
        <label htmlFor={decisionId}>Attendance status</label>
        <div style={{ position: "relative" }}>
          <select id={decisionId} name="decision" required value={decision}
            style={{
              appearance: "none", backgroundColor: "var(--surface, #101615)",
              border: `1px solid ${errors?.decision ? "#f87171" : "var(--border, #35413c)"}`,
              borderRadius: 10, boxSizing: "border-box", color: "var(--text, #f1f5f4)",
              colorScheme: "dark", display: "block", font: "inherit", minHeight: 50,
              padding: "0 46px 0 14px", width: "100%",
            }}
            aria-invalid={Boolean(errors?.decision)} aria-describedby={errors?.decision ? `${decisionId}-error` : undefined}
            onChange={(event) => setDecision(event.target.value)}>
            <option value="" disabled>Select status</option>
            <option value="present">Present</option>
            <option value="absent">Absent</option>
          </select>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"
            style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}>
            <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        {errors?.decision && <FieldError id={`${decisionId}-error`} message={errors.decision} />}
      </div>
      {decision === "present" && <>
        <PayrollTimeField label="Clock-in" name="clockIn" initialTime="08:00" value={clockIn} onChange={setClockIn} error={errors?.clockIn} required />
        <PayrollTimeField label="Clock-out" name="clockOut" initialTime="17:00" value={clockOut} onChange={setClockOut} error={errors?.clockOut} required />
      </>}
      <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit correction"}</button>
    </form>}
    {state.error && <p className="auth-feedback auth-error" role="alert">{state.error}</p>}
  </>;
}
