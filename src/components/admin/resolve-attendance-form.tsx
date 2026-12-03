"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { resolveAttendance, reviewAttendance } from "@/app/actions/admin-attendance";
import { AttendanceWorkerToggle } from "@/components/admin/attendance-worker-toggle";
import { PayrollTimeField } from "@/components/admin/payroll-time-field";
import { payrollAttendanceTimes, type AttendanceScanRow } from "@/lib/attendance/admin-scan";

const workersPerPage = 10;
const saveError = "The correction could not be saved.";
const statusFieldStyle: CSSProperties = {
  display: "grid", gridColumn: "1 / -1", gridTemplateColumns: "max-content minmax(0, 1fr)",
  alignItems: "center", gap: 12, fontSize: 14,
};
const statusSelectStyle: CSSProperties = {
  appearance: "none", backgroundColor: "var(--raised)", border: "1px solid #44534e",
  borderRadius: 9, color: "var(--text)", colorScheme: "dark", minHeight: 44,
  padding: "0 38px 0 14px", width: "100%",
};
const statusChevronStyle: CSSProperties = {
  position: "absolute", insetInlineEnd: 16, top: "50%", width: 8, height: 8,
  border: "solid var(--text)", borderWidth: "0 2px 2px 0",
  transform: "translateY(-70%) rotate(45deg)", pointerEvents: "none",
};
const statusOptionStyle: CSSProperties = { backgroundColor: "var(--surface)", color: "var(--text)" };

type CorrectionDraft = { decision: string; clockIn: string; clockOut: string };
type PlannedCorrection = { row: AttendanceScanRow; draft: CorrectionDraft; source: "manual" | "pending" };

function rowKey(row: AttendanceScanRow) {
  return `${row.worker_id}/${row.work_date}`;
}

function groupByWorker(rows: AttendanceScanRow[]) {
  const workers = new Map<string, { id: string; name: string; dates: AttendanceScanRow[] }>();
  for (const row of rows) {
    const worker = workers.get(row.worker_id);
    if (worker) worker.dates.push(row);
    else workers.set(row.worker_id, { id: row.worker_id, name: row.worker_name, dates: [row] });
  }
  for (const worker of workers.values()) {
    worker.dates.sort((a, b) => a.work_date.localeCompare(b.work_date));
  }
  return [...workers.values()].sort((a, b) => a.name.localeCompare(b.name, "id-ID") || a.id.localeCompare(b.id));
}

function localTime(value: string | null, timeZone: string, showSeconds = false) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    second: showSeconds ? "2-digit" : undefined,
  }).format(new Date(value));
}

function initialDraft(row: AttendanceScanRow): CorrectionDraft {
  const { clockIn, clockOut } = payrollAttendanceTimes(row);
  return {
    decision: "",
    clockIn: localTime(clockIn, row.timezone),
    clockOut: localTime(clockOut, row.timezone),
  };
}

function planCorrection(row: AttendanceScanRow, draft?: CorrectionDraft): PlannedCorrection | undefined {
  if (draft?.decision) return { row, draft, source: "manual" };
  const { clockIn, clockOut } = payrollAttendanceTimes(row);
  if (!clockIn || !clockOut) return;

  if (row.assignment_status === "submitted" || row.attendance_status === "pending_review") {
    return { row, draft: { ...initialDraft(row), decision: "present" }, source: "pending" };
  }
}

async function saveRow(row: AttendanceScanRow, draft: CorrectionDraft) {
  const data = new FormData();
  data.set("workerId", row.worker_id);
  data.set("workDate", row.work_date);
  data.set("decision", draft.decision);
  data.set("clockIn", draft.clockIn);
  data.set("clockOut", draft.clockOut);

  const proposed = row.assignment_status === "submitted";
  const approvalId = proposed ? row.assignment_id : row.attendance_day_id;
  const initial = initialDraft(row);
  const sameStatus = draft.decision === (proposed ? row.proposed_decision : "present");
  const sameTimes = draft.decision === "absent" ||
    (draft.clockIn && draft.clockOut && draft.clockIn === initial.clockIn && draft.clockOut === initial.clockOut);
  try {
    if (approvalId && (proposed || row.attendance_status === "pending_review") && sameStatus && sameTimes) {
      data.set(proposed ? "assignmentId" : "attendanceDayId", approvalId);
      data.set("decision", "approve");
      if (!proposed && row.clock_in_approved !== row.clock_out_approved) {
        data.set("clock", row.clock_in_approved ? "clock_out" : "clock_in");
      }
      const result = await reviewAttendance(null, data);
      return !result ? saveError : "error" in result ? result.error : null;
    }
    if (row.clock_in_approved) data.delete("clockIn");
    if (row.clock_out_approved) data.delete("clockOut");
    const result = await resolveAttendance(data);
    return result.error ?? null;
  } catch {
    return saveError;
  }
}

export function ResolveAttendanceList({ rows, formatDate, disabled, saving, setSaving, onSaved }: {
  rows: AttendanceScanRow[];
  formatDate: (date: string) => string;
  disabled: boolean;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onSaved: (keys: Set<string>) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, CorrectionDraft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const errorTimeout = useRef<number | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [expandedWorkers, setExpandedWorkers] = useState<Set<string>>(() => new Set());
  const confirmationDialog = useRef<HTMLDialogElement>(null);
  const [planned, setPlanned] = useState<PlannedCorrection[]>([]);
  const workers = groupByWorker(rows);
  const pageCount = Math.max(1, Math.ceil(workers.length / workersPerPage));
  const visiblePage = Math.min(page, pageCount);
  const changed = rows.filter((row) => drafts[rowKey(row)]?.decision);
  const locked = disabled || saving;

  useEffect(() => () => window.clearTimeout(errorTimeout.current), []);

  function confirmSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    setPlanned(rows.flatMap((row) => {
      const correction = planCorrection(row, drafts[rowKey(row)]);
      return correction ? [correction] : [];
    }));
    confirmationDialog.current?.showModal();
  }

  async function save() {
    if (locked || !planned.length) return;
    confirmationDialog.current?.close();
    setSaving(true);
    try {
      const saved = new Set<string>();
      const failures: Record<string, string> = {};
      for (const { row, draft } of planned) {
        const key = rowKey(row);
        const error = await saveRow(row, draft);
        if (error) failures[key] = error;
        else saved.add(key);
      }
      window.clearTimeout(errorTimeout.current);
      setErrors(failures);
      if (Object.keys(failures).length) {
        errorTimeout.current = window.setTimeout(() => setErrors({}), 5_000);
      }
      setDrafts((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => !saved.has(key))));
      const remainingWorkers = workers.filter((worker) => worker.dates.some((row) => !saved.has(rowKey(row))));
      const firstFailure = remainingWorkers.findIndex((worker) => worker.dates.some((row) => failures[rowKey(row)]));
      setExpandedWorkers((previous) => new Set([
        ...previous, ...remainingWorkers.filter((worker) => worker.dates.some((row) => failures[rowKey(row)])).map((worker) => worker.id),
      ]));
      setPage(firstFailure < 0 ? Math.min(visiblePage, Math.max(1, Math.ceil(remainingWorkers.length / workersPerPage)))
        : Math.floor(firstFailure / workersPerPage) + 1);
      onSaved(saved);
    } finally {
      setSaving(false);
    }
  }

  const manualCount = planned.filter(({ source }) => source === "manual").length;
  const pendingCount = planned.filter(({ source }) => source === "pending").length;
  const skippedCount = rows.length - planned.length;

  return <section className="payroll-panel payroll-corrections" aria-labelledby="payroll-corrections-title">
    <div className="correction-heading"><h2 id="payroll-corrections-title" tabIndex={-1}>Resolve attendance before downloading payroll</h2></div>
    <form onSubmit={confirmSave} aria-busy={saving} noValidate>
      <ul className="registration-list worker-directory-list">
        {workers.slice((visiblePage - 1) * workersPerPage, visiblePage * workersPerPage).map((worker) => (
          <li key={worker.id} className="registration-card worker-directory-card pending-attendance-card">
            <div className="registration-identity correction-worker-heading payroll-correction-worker-heading">
              <h3><AttendanceWorkerToggle name={worker.name} expanded={expandedWorkers.has(worker.id)}
                controls={`payroll-dates-${worker.id}`} onToggle={() => setExpandedWorkers((previous) => {
                  const next = new Set(previous);
                  if (next.has(worker.id)) next.delete(worker.id);
                  else next.add(worker.id);
                  return next;
                })} /></h3>
            </div>
            <ul className="correction-dates" id={`payroll-dates-${worker.id}`} hidden={!expandedWorkers.has(worker.id)}>
              {worker.dates.map((row) => {
                const key = rowKey(row);
                const initial = initialDraft(row);
                const draft = drafts[key] ?? initial;
                const pending = row.assignment_status === "submitted" || row.attendance_status === "pending_review";
                const pendingClock = row.clock_in_pending ? "Clock-in" : row.clock_out_pending ? "Clock-out" : null;
                const suggested = row.assignment_status === "submitted" ? row.proposed_decision : pending ? "present" : null;
                const previewTimes = !draft.decision && suggested === "present";
                const { clockIn: recordedIn, clockOut: recordedOut } = payrollAttendanceTimes(row);
                const sameRecordedMinute = suggested === "present" && initial.clockIn && initial.clockIn === initial.clockOut
                  && recordedIn && recordedOut && Date.parse(recordedOut) > Date.parse(recordedIn);
                function update(values: Partial<CorrectionDraft>) {
                  setDrafts((previous) => ({ ...previous, [key]: { ...(previous[key] ?? initial), ...values } }));
                  setErrors((previous) => {
                    const next = { ...previous };
                    delete next[key];
                    return next;
                  });
                }

                return <li key={key} className="correction-date payroll-correction-date" style={{ gap: 12, paddingBlock: 16 }}>
                  <div className="correction-date-details">
                    <time dateTime={row.work_date}>{formatDate(row.work_date)}</time>
                    {(pending || pendingClock) && <span>Pending Approval{pendingClock && ` · ${pendingClock}`}</span>}
                    {suggested && <> · {suggested === "present" ? "Hadir" : "Absent"}</>}
                  </div>
                  <fieldset className="payroll-correction-row" style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}
                    disabled={locked} aria-label={formatDate(row.work_date)}>
                    <label style={statusFieldStyle}>
                      <span>Status</span>
                      <span style={{ position: "relative", display: "grid", minWidth: 0 }}>
                        <select style={statusSelectStyle} value={draft.decision} onChange={(event) => update({ decision: event.target.value })}>
                          <option style={statusOptionStyle} value="">Keep unchanged</option>
                          <option style={statusOptionStyle} value="present">Hadir</option>
                          <option style={statusOptionStyle} value="absent">Absent</option>
                        </select>
                        <span aria-hidden="true" style={statusChevronStyle} />
                      </span>
                    </label>
                    {(draft.decision === "present" || previewTimes) && <>
                      {!row.clock_in_approved && <PayrollTimeField label="Clock-in" initialTime="08:00" value={previewTimes ? initial.clockIn : draft.clockIn}
                        disabled={previewTimes} onChange={(clockIn) => update({ clockIn })} />}
                      {!row.clock_out_approved && <PayrollTimeField label="Clock-out" initialTime="17:00" value={previewTimes ? initial.clockOut : draft.clockOut}
                        disabled={previewTimes} onChange={(clockOut) => update({ clockOut })} />}
                      {!row.clock_in_approved && !row.clock_out_approved && sameRecordedMinute && <p className="payroll-rule-hint">
                        Recorded in the same minute. Clock-in {localTime(recordedIn, row.timezone, true)}, clock-out {localTime(recordedOut, row.timezone, true)}.
                      </p>}
                    </>}
                    {errors[key] && <p className="auth-feedback auth-error payroll-correction-context" role="alert">{errors[key]}</p>}
                  </fieldset>
                </li>;
              })}
            </ul>
          </li>
        ))}
      </ul>
      {pageCount > 1 && <nav className="worker-pagination" aria-label="Payroll correction pagination">
        <button type="button" className="worker-page-button" disabled={locked || visiblePage === 1} onClick={() => setPage(visiblePage - 1)}>Previous</button>
        <span className="worker-page-summary">Page {visiblePage} of {pageCount}</span>
        <button type="button" className="worker-page-button" disabled={locked || visiblePage === pageCount} onClick={() => setPage(visiblePage + 1)}>Next</button>
      </nav>}
      <div className="correction-send">
        <p className="pending-attendance-count" role="status">{changed.length} {changed.length === 1 ? "correction" : "corrections"} selected</p>
        <div className="pending-attendance-buttons" style={{ justifyContent: "start" }}>
          <button type="submit" className="button button-primary" disabled={locked}>
            {saving ? "Saving…" : "Save corrections"}
          </button>
        </div>
      </div>
    </form>
    <dialog ref={confirmationDialog} className="payroll-time-dialog" aria-labelledby="payroll-correction-confirm-title">
      <h3 id="payroll-correction-confirm-title">Confirm attendance corrections</h3>
      {planned.length ? <>
        <p>Save {planned.length} {planned.length === 1 ? "correction" : "corrections"} across all pages?</p>
        <ul className="payroll-rule-hint" style={{ listStyle: "disc", paddingInlineStart: 20, marginBlockStart: 12 }}>
          {manualCount > 0 && <li>{manualCount} with manually selected status</li>}
          {pendingCount > 0 && <li>{pendingCount} approved using the Pending Approval data</li>}
          {skippedCount > 0 && <li>{skippedCount} left unchanged. Select a status to resolve these rows.</li>}
        </ul>
      </> : <p>Select a status for at least one row before saving.</p>}
      <div className="payroll-time-actions">
        <button type="button" className="button button-secondary" autoFocus onClick={() => confirmationDialog.current?.close()}>
          {planned.length ? "Cancel" : "Close"}
        </button>
        {planned.length > 0 && <button type="button" className="button button-primary" onClick={save}>Confirm save</button>}
      </div>
    </dialog>
  </section>;
}
