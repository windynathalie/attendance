"use client";

import { useEffect, useState, type FormEvent } from "react";
import { assignCorrections, scanCorrections, selectAllCorrections } from "@/app/actions/admin-attendance";
import { AttendanceWorkerToggle } from "@/components/admin/attendance-worker-toggle";
import { AttendanceSelectionCheckbox } from "@/components/admin/attendance-selection-checkbox";
import { CalendarField } from "@/components/ui/calendar-field";

type CorrectionPage = NonNullable<Awaited<ReturnType<typeof scanCorrections>>["page"]>;
type SearchRange = { start: string; end: string };
type CalendarName = "start" | "end" | "closes";
type CalendarErrors = Partial<Record<CalendarName, string>>;
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });

function ClockStatus({ label, present }: { label: string; present: boolean }) {
  return <span className="correction-clock-status">
    <svg aria-hidden="true" className={present ? "is-present" : "is-missing"} viewBox="0 0 20 20" fill="none">
      <path d={present ? "m4 10 4 4 8-8" : "m5 5 10 10M15 5 5 15"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    {label}<span className="sr-only">{present ? " recorded" : " missing"}</span>
  </span>;
}

export function AttendanceCorrectionQueue({ timeZone, latestWorkDate }: { timeZone?: string; latestWorkDate: string }) {
  const [range, setRange] = useState<SearchRange>();
  const [page, setPage] = useState<CorrectionPage>();
  const [selected, setSelected] = useState(new Set<string>());
  const [expandedWorkers, setExpandedWorkers] = useState(new Set<string>());
  const [snapshot, setSnapshot] = useState<{ keys: Set<string>; token: string }>();
  const [busy, setBusy] = useState<"search" | "page" | "select" | "send">();
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(undefined), 5_000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);
  const [fieldErrors, setFieldErrors] = useState<CalendarErrors>({});
  const [correctionEnd, setCorrectionEnd] = useState("");
  const canSend = !busy && selected.size > 0 && !!timeZone && !!correctionEnd;
  const selectedWorkers = new Set([...selected].map((key) => key.split("/")[0])).size;
  const allSelected = busy === "select" || (selected.size > 0 && selected.size === (snapshot?.keys.size ?? page?.eligibleDateCount));

  async function load(target: SearchRange, number: number) {
    const result = await scanCorrections(target.start, target.end, number);
    if (result.page) setPage(result.page);
    return result.error;
  }

  function showFieldErrors(form: HTMLFormElement, errors: CalendarErrors) {
    setFieldErrors((current) => ({ ...current, ...errors }));
    requestAnimationFrame(() => form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
  }

  function clearFieldErrors(first: CalendarName, second: CalendarName) {
    setFieldErrors((current) => ({ ...current, [first]: undefined, [second]: undefined }));
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const target = { start: String(form.get("start")), end: String(form.get("end")) };
    if (target.start > latestWorkDate || target.end > latestWorkDate) {
      const message = "Select a date before today in the site time zone.";
      showFieldErrors(event.currentTarget, {
        start: target.start > latestWorkDate ? message : undefined,
        end: target.end > latestWorkDate ? message : undefined,
      });
      return;
    }
    if (!target.start || !target.end || target.start > target.end) {
      showFieldErrors(event.currentTarget, {
        start: target.start ? undefined : "Select a start date.",
        end: !target.end ? "Select an end date." : target.start > target.end ? "End Date must be on or after Start Date." : undefined,
      });
      return;
    }
    setFieldErrors({});
    setCorrectionEnd("");
    setRange(target);
    setPage(undefined);
    setSelected(new Set());
    setExpandedWorkers(new Set());
    setSnapshot(undefined);
    setFeedback(undefined);
    setBusy("search");
    try {
      const error = await load(target, 1);
      if (error) setFeedback({ text: error, error: true });
    } catch {
      setFeedback({ text: "Attendance could not be loaded. Try again.", error: true });
    } finally {
      setBusy(undefined);
    }
  }

  async function changePage(number: number) {
    if (!range || busy) return;
    setFeedback(undefined);
    setBusy("page");
    try {
      const error = await load(range, number);
      if (error) setFeedback({ text: error, error: true });
    } catch {
      setFeedback({ text: "This page could not be loaded. Try again.", error: true });
    } finally {
      setBusy(undefined);
    }
  }

  function toggleDates(keys: string[], checked: boolean) {
    if (checked && snapshot && keys.some((key) => !snapshot.keys.has(key))) setSnapshot(undefined);
    setSelected((previous) => {
      const next = new Set(previous);
      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  async function toggleAll(checked: boolean) {
    if (!range || busy) return;
    setFeedback(undefined);
    if (!checked) {
      setSelected(new Set());
      setSnapshot(undefined);
      return;
    }
    setBusy("select");
    try {
      const result = await selectAllCorrections(range.start, range.end);
      if (result.keys && result.snapshot) {
        const keys = new Set(result.keys);
        setSelected(keys);
        setSnapshot({ keys, token: result.snapshot });
        if (!keys.size) setFeedback({ text: "No attendance dates are eligible for correction." });
      } else {
        setFeedback({ text: result.error ?? "The selection could not be loaded. Try again.", error: true });
      }
    } catch {
      setFeedback({ text: "The selection could not be loaded. Try again.", error: true });
    } finally {
      setBusy(undefined);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!range || !page || !timeZone || busy || !selected.size) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const closes = String(form.get("closes") ?? "");
    if (!closes) {
      showFieldErrors(formElement, { closes: "Select a correction end date." });
      return;
    }
    setFeedback(undefined);
    setBusy("send");
    try {
      const selection = snapshot
        ? { snapshot: snapshot.token, excluded: [...snapshot.keys].filter((key) => !selected.has(key)) }
        : { keys: [...selected] };
      const result = await assignCorrections(range.start, range.end, selection, closes, timeZone);
      if (result.fieldErrors) {
        showFieldErrors(formElement, result.fieldErrors);
      } else if (result.changed || result.rows) {
        const processed = new Set(result.rows?.map((row) => `${row.worker_id}/${row.work_date}`));
        setSelected(result.changed ? new Set() : new Set([...selected].filter((key) => !processed.has(key))));
        setSnapshot(undefined);
        const refreshError = await load(range, page.page).catch(() => "The list could not be refreshed. Search again to see the latest results.");
        const assigned = result.rows?.filter((row) => row.status === "assigned").length ?? 0;
        const text = result.changed ? result.error : [`${assigned} of ${selected.size} correction requests assigned.`, result.error].filter(Boolean).join(" ");
        setFeedback({ text: [text, refreshError].filter(Boolean).join(" "), error: Boolean(result.error || refreshError || assigned < selected.size) });
      } else {
        setFeedback({ text: result.error ?? "No correction requests were assigned.", error: true });
      }
    } catch {
      setFeedback({ text: "The requests could not be sent. Search again before retrying.", error: true });
    } finally {
      setBusy(undefined);
    }
  }

  return <>
    <form onSubmit={search} className="payroll-build-form correction-calendar-form" noValidate>
      <CalendarField name="start" label="Start Date" placeholder="Enter start date" max={latestWorkDate} disabled={!!busy} error={fieldErrors.start} onChange={() => clearFieldErrors("start", "end")} />
      <CalendarField name="end" label="End Date" placeholder="Enter end date" max={latestWorkDate} disabled={!!busy} error={fieldErrors.end} onChange={() => clearFieldErrors("end", "start")} />
      <button className="button button-secondary" disabled={!!busy}>{busy === "search" ? "Finding attendance…" : "Find Incomplete Attendance"}</button>
    </form>
    {!page && feedback && <p className="auth-feedback auth-error pending-attendance-feedback" role="alert">{feedback.text}</p>}
    {page && <section className="correction-results" aria-labelledby="correction-results-title">
      <div className="correction-heading">
        <h2 id="correction-results-title">Worker List for Attendance Correction</h2>
        {page.eligibleDateCount > 0 && <AttendanceSelectionCheckbox checked={allSelected} mixed={selected.size > 0 && !allSelected} disabled={!!busy} onChange={toggleAll}>Select all workers</AttendanceSelectionCheckbox>}
      </div>
      {page.workerCount === 0 ? <p className="worker-status-empty">No incomplete attendance in this range.</p> : <>
        <ul className="registration-list worker-directory-list" aria-busy={busy === "page"}>
          {page.workers.map((worker) => {
            const keys = worker.dates.filter((row) => row.selectable).map((row) => `${row.worker_id}/${row.work_date}`);
            const workerSelected = busy === "select" ? keys.length : keys.filter((key) => selected.has(key)).length;
            const expanded = expandedWorkers.has(worker.worker_id);
            const datesId = `correction-dates-${worker.worker_id}`;
            return <li className="registration-card worker-directory-card pending-attendance-card" key={worker.worker_id}>
              <div className="registration-identity correction-worker-heading">
                <h3><AttendanceWorkerToggle name={worker.worker_name} expanded={expanded} controls={datesId}
                  onToggle={() => setExpandedWorkers((previous) => {
                    const next = new Set(previous);
                    if (next.has(worker.worker_id)) next.delete(worker.worker_id);
                    else next.add(worker.worker_id);
                    return next;
                  })} /></h3>
                {keys.length > 0 && <AttendanceSelectionCheckbox checked={workerSelected === keys.length} mixed={workerSelected > 0 && workerSelected < keys.length}
                  disabled={!!busy} onChange={(checked) => toggleDates(keys, checked)}><span className="sr-only">Select {worker.worker_name}</span></AttendanceSelectionCheckbox>}
              </div>
              <ul className="correction-dates" id={datesId} hidden={!expanded}>
                {worker.dates.map((row) => {
                  const key = `${row.worker_id}/${row.work_date}`;
                  const date = dateFormat.format(new Date(`${row.work_date}T00:00:00Z`));
                  return <li className="correction-date" key={key}>
                    <div className="correction-date-details">
                      <time dateTime={row.work_date}>{date}</time>
                      {row.attendance_status === "needs_correction" && <span>Invalid clock times</span>}
                      {row.assignment_status && <span className="correction-assignment-status">{row.assignment_expired ? "Expired" : row.assignment_status.replaceAll("_", " ")}</span>}
                    </div>
                    <div className="correction-clock-statuses">
                      <ClockStatus label="Clock In" present={!!row.clock_in_at} />
                      <ClockStatus label="Clock Out" present={!!row.clock_out_at} />
                    </div>
                    {row.selectable && <AttendanceSelectionCheckbox checked={busy === "select" || selected.has(key)} disabled={!!busy}
                      onChange={(checked) => toggleDates([key], checked)}><span className="sr-only">Select {worker.worker_name} on {date}</span></AttendanceSelectionCheckbox>}
                  </li>;
                })}
              </ul>
            </li>;
          })}
        </ul>
        <nav className="worker-pagination" aria-label="Attendance correction pagination">
          <button type="button" className={`worker-page-button${busy || page.page <= 1 ? " is-disabled" : ""}`} disabled={!!busy || page.page <= 1} onClick={() => changePage(page.page - 1)}>Previous</button>
          <span className="worker-page-summary">{busy === "page" ? "Loading…" : `Page ${page.page} of ${page.pageCount}`}</span>
          <button type="button" className={`worker-page-button${busy || page.page >= page.pageCount ? " is-disabled" : ""}`} disabled={!!busy || page.page >= page.pageCount} onClick={() => changePage(page.page + 1)}>Next</button>
        </nav>
        <div className="correction-send">
          <p className="pending-attendance-count" role="status" aria-atomic="true">{busy === "select" ? "Selecting workers…" : `${selectedWorkers} ${selectedWorkers === 1 ? "worker" : "workers"} selected · ${selected.size} attendance ${selected.size === 1 ? "transaction" : "transactions"}`}</p>
          <form onSubmit={send} className="payroll-build-form correction-calendar-form" noValidate>
            <CalendarField name="closes" label="Correction End Date" placeholder="Enter correction end date" disabled={!!busy} error={fieldErrors.closes} onChange={(closes) => {
              setCorrectionEnd(closes);
              setFieldErrors((current) => ({ ...current, closes: undefined }));
            }} />
            <button type="submit" className="button button-primary" disabled={!canSend}>{busy === "send" ? "Sending…" : "Send to Selected Workers"}</button>
          </form>
          {!timeZone && <p className="auth-feedback auth-error" role="alert">An active time zone in Location Rules is required to send corrections.</p>}
        </div>
      </>}
      {feedback && <p className={`auth-feedback pending-attendance-feedback ${feedback.error ? "auth-error" : "auth-success"}`} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    </section>}
  </>;
}
