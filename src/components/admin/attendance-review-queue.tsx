"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { AttendanceWorkerToggle } from "@/components/admin/attendance-worker-toggle";
import { AttendanceSelectionCheckbox } from "@/components/admin/attendance-selection-checkbox";

type ReviewItem = {
  key: string;
  label: string;
  time?: string;
  details?: { label: string; time: string }[];
  evidenceUrl?: string;
};

export type ReviewPage = {
  page: number;
  pageCount: number;
  totalItems: number;
  rows: { id: string; workerId: string; name: string; date: string; items: ReviewItem[] }[];
};

type PageResult = { page?: ReviewPage; error?: string };
type ReviewQueueProps = {
  initialPage?: ReviewPage;
  initialError?: string;
  kind: "clock" | "correction";
  loadPage: (page: number) => Promise<PageResult>;
  selectAll: () => Promise<{ keys?: string[]; error?: string }>;
  decide: (keys: string[], decision: "approve" | "reject", reason: string) =>
    Promise<{ succeeded?: string[]; failed?: number; error?: string }>;
};

export function AttendanceReviewQueue({ initialPage, initialError, kind, loadPage, selectAll, decide }: ReviewQueueProps) {
  const queueId = useId();
  const isClock = kind === "clock";
  const plural = `${kind}s`;
  const countLabel = (count: number) => `${count} ${count === 1 ? kind : plural}`;
  const emptyMessage = isClock ? "No clocks awaiting approval" : "No submitted worker corrections awaiting approval";
  const [page, setPage] = useState(initialPage);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expandedWorkers, setExpandedWorkers] = useState(new Set<string>());
  const [reason, setReason] = useState("");
  const [showReason, setShowReason] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(initialError ? { text: initialError, error: true } : null);
  const [pending, startTransition] = useTransition();
  const [selectingAll, setSelectingAll] = useState(false);
  const [selectionTotal, setSelectionTotal] = useState<number>();
  const busy = pending || selectingAll;
  const selectAllRef = useRef<HTMLInputElement>(null);
  const workers = new Map<string, ReviewPage["rows"]>();
  let visibleCount = 0;
  for (const day of page?.rows ?? []) {
    if (!day.items.length) continue;
    visibleCount += day.items.length;
    const days = workers.get(day.workerId);
    if (days) days.push(day);
    else workers.set(day.workerId, [day]);
  }
  const total = selectionTotal ?? (page?.pageCount === 1 ? visibleCount : page?.totalItems ?? 0);
  const allSelected = selectingAll || (total > 0 && selected.size === total);

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selected.size > 0 && !allSelected;
  }, [allSelected, selected.size]);

  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(null), 5_000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  async function changePage(number: number) {
    const result = await loadPage(number);
    if (result.page) {
      setPage(result.page);
      setSelectionTotal(undefined);
    }
    return result.error;
  }

  function navigate(number: number) {
    startTransition(async () => {
      const error = await changePage(number);
      setMessage(error ? { text: error, error: true } : null);
    });
  }

  function toggleItems(keys: string[], checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  async function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
      return;
    }
    setSelectingAll(true);
    setMessage(null);
    try {
      const result = await selectAll();
      if (result.keys) {
        setSelected(new Set(result.keys));
        setSelectionTotal(result.keys.length);
      } else {
        setMessage({ text: result.error ?? "The pending selection could not be loaded.", error: true });
      }
    } catch {
      setMessage({ text: "The pending selection could not be loaded. Try again.", error: true });
    } finally {
      setSelectingAll(false);
    }
  }

  function submit(decision: "approve" | "reject") {
    if (busy || !selected.size || (decision === "reject" && (!showReason || !reason.trim()))) return;
    startTransition(async () => {
      const result = await decide([...selected], decision, reason);
      const completed = new Set(result.succeeded ?? []);
      if (completed.size) setSelected(new Set([...selected].filter((key) => !completed.has(key))));
      const pageError = await changePage(page?.page ?? 1);
      if (result.failed || result.error) {
        const pending = await selectAll();
        if (pending.keys) {
          const remaining = new Set(pending.keys);
          setSelected(new Set([...selected].filter((key) => !completed.has(key) && remaining.has(key))));
        }
      }
      if (!result.error && !result.failed) {
        setShowReason(false);
        setReason("");
      }
      const text = result.error ?? `${countLabel(completed.size)} ${decision === "approve" ? "approved" : "rejected"}.${result.failed ? ` ${result.failed} could not be processed.` : ""}`;
      setMessage({ text: pageError ? `${text} ${pageError}` : text, error: Boolean(result.error || result.failed || pageError) });
    });
  }

  const titleId = isClock ? "attendance-title" : "submitted-corrections-title";

  return <section className="pending-attendance-queue" aria-labelledby={titleId}>
    <div className="admin-title-row pending-attendance-heading">
      <h1 className="pending-attendance-title" id={titleId}>{isClock ? "Attendance Pending Approval" : "Submitted Worker Corrections"}</h1>
      {page && total > 0 && <label className="pending-attendance-choice pending-attendance-select-all">
        <input ref={selectAllRef} type="checkbox" checked={allSelected} disabled={busy || !page.totalItems} onChange={toggleAll} />
        Select all pending {plural}
      </label>}
    </div>
    {message?.error && <p className="auth-feedback auth-error pending-attendance-feedback" role="alert">{message.text}</p>}
    {!page && <button className="button button-secondary" type="button" disabled={busy} onClick={() => navigate(1)}>Retry</button>}
    {page && total === 0 && <p>{emptyMessage}.</p>}
    {page && total > 0 && visibleCount === 0 && <p>{emptyMessage} on this page.</p>}
    {page && total > 0 && <>
      <ul className="registration-list worker-directory-list">
        {[...workers].map(([workerId, days]) => {
          const keys = days.flatMap(({ items }) => items.map(({ key }) => key));
          const { name } = days[0];
          const selectedCount = selectingAll ? keys.length : keys.filter((key) => selected.has(key)).length;
          return <li className="registration-card worker-directory-card pending-attendance-card" key={workerId}>
            <div className="registration-identity correction-worker-heading">
              <h2><AttendanceWorkerToggle name={name} expanded={expandedWorkers.has(workerId)}
                controls={`${queueId}-dates-${workerId}`} onToggle={() => setExpandedWorkers((previous) => {
                  const next = new Set(previous);
                  if (next.has(workerId)) next.delete(workerId);
                  else next.add(workerId);
                  return next;
                })} /></h2>
              {keys.length > 0 && <AttendanceSelectionCheckbox checked={selectedCount === keys.length}
                mixed={selectedCount > 0 && selectedCount < keys.length} disabled={busy}
                onChange={(checked) => toggleItems(keys, checked)}>
                <span className="sr-only">Select {name}</span>
              </AttendanceSelectionCheckbox>}
            </div>
            <div id={`${queueId}-dates-${workerId}`} hidden={!expandedWorkers.has(workerId)}>
              {days.map((day) => <div className="pending-attendance-day" key={day.id}>
                <h3 className="pending-attendance-date-title">{day.date}</h3>
                <ul className="correction-dates">
                  {day.items.map(({ key, label, time, details, evidenceUrl }) => <li className="pending-attendance-item" key={key}>
                    <div className="pending-attendance-details">
                      {(details ?? [{ label, time, evidenceUrl }]).map((detail) => <div className="pending-attendance-detail" key={detail.label}>
                        <h4 className="pending-attendance-item-title">{detail.label}</h4>
                        {detail.time && <p className="pending-attendance-time">Jam: <strong>{detail.time}</strong></p>}
                        {"evidenceUrl" in detail && detail.evidenceUrl && <p><a className="nav-link" href={detail.evidenceUrl} target="_blank" rel="noreferrer">Evidence</a></p>}
                      </div>)}
                    </div>
                    <div className="pending-attendance-item-selection">
                      <AttendanceSelectionCheckbox checked={selectingAll || selected.has(key)} disabled={busy}
                        onChange={(checked) => toggleItems([key], checked)}>
                        <span className="sr-only">{label}, {day.name}, {day.date}</span>
                      </AttendanceSelectionCheckbox>
                    </div>
                  </li>)}
                </ul>
              </div>)}
            </div>
          </li>;
        })}
      </ul>
      <nav className="worker-pagination" aria-label={isClock ? "Pending attendance pagination" : "Submitted corrections pagination"}>
        <button className={`worker-page-button${busy || page.page <= 1 ? " is-disabled" : ""}`} type="button"
          disabled={busy || page.page <= 1} onClick={() => navigate(page.page - 1)}>Previous</button>
        <span className="worker-page-summary">Page {page.page} of {page.pageCount}</span>
        <button className={`worker-page-button${busy || page.page >= page.pageCount ? " is-disabled" : ""}`} type="button"
          disabled={busy || page.page >= page.pageCount} onClick={() => navigate(page.page + 1)}>Next</button>
      </nav>
      <form className="review-actions pending-attendance-actions" onSubmit={(event) => { event.preventDefault(); submit("reject"); }}>
        <p className="pending-attendance-count" role="status" aria-atomic="true">{selectingAll ? `Selecting pending ${plural}…` : `${countLabel(selected.size)} selected`}</p>
        {showReason && <label className="form-field"><span>Reason to reject</span>
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={2000} rows={2} disabled={busy} />
        </label>}
        <div className="pending-attendance-buttons">
          {showReason ? <button className="button button-danger" key="confirm" type="submit" disabled={busy || !selected.size || !reason.trim()}>Confirm Reject</button>
            : <button className="button button-danger" key="show" type="button" disabled={busy || selected.size === 0} onClick={() => setShowReason(true)}>Reject</button>}
          {showReason && <button className="button button-secondary" type="button" disabled={busy} onClick={() => setShowReason(false)}>Cancel</button>}
          {!showReason && <button className="button button-primary" type="button" disabled={busy || selected.size === 0} onClick={() => submit("approve")}>Approve</button>}
        </div>
      </form>
    </>}
    {pending && <p className="worker-status-empty" role="status">Working…</p>}
    {message && !message.error && <p className="auth-feedback auth-success pending-attendance-feedback" role="status">{message.text}</p>}
  </section>;
}
