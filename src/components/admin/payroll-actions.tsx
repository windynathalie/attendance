"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { PayrollTimeField } from "@/components/admin/payroll-time-field";
import { ResolveAttendanceList } from "@/components/admin/resolve-attendance-form";
import { CalendarField } from "@/components/ui/calendar-field";
import { FieldError } from "@/components/ui/field-error";
import type { AttendanceScanRow } from "@/lib/attendance/admin-scan";

const payrollDay = new Intl.DateTimeFormat("id-ID", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});
const wholeRupiah = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

type PayrollExport = { body: string; filename: string };
type FieldErrors = Record<string, string>;

function formatPayrollDate(date: string) {
  return payrollDay.format(new Date(`${date}T00:00:00Z`));
}

function shiftDate(date: string, days: number) {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function daysBetween(start: string, end: string) {
  const first = Date.parse(start);
  const last = Date.parse(end);
  const length = (last - first) / 86400000 + 1;
  return Number.isInteger(length) && length >= 1 && length <= 7
    ? Array.from({ length }, (_, index) => new Date(first + index * 86400000).toISOString().slice(0, 10))
    : [];
}

function PayrollWageField({ name, label, required, error, onChange }: {
  name: string;
  label: string;
  required: boolean;
  error?: string;
  onChange: () => void;
}) {
  const id = useId();
  const [digits, setDigits] = useState("");
  const [focused, setFocused] = useState(false);
  const displayValue = focused || !digits ? digits : wholeRupiah.format(BigInt(digits));

  return <div className="form-field">
    <label htmlFor={id}>{label}</label>
    <input id={id} name={name + "-display"} type="text" inputMode="numeric" placeholder="e.g. 1.000.000,00" required={required}
      aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
      value={displayValue} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onChange={(event) => {
        const value = event.currentTarget.value.trim();
        if (!/^(?:[0-9]*|[0-9]{1,3}(?:\.[0-9]{3})+)(?:,00)?$/.test(value)) return;
        setDigits(value.replace(/,00$/, "").replaceAll(".", "").replace(/^0+/, ""));
        onChange();
      }} />
    <input type="hidden" name={name} value={digits} />
    {error && <FieldError id={`${id}-error`} message={error} />}
  </div>;
}

function DayFields({ prefix, optional = false, errors, clearError }: {
  prefix: string;
  optional?: boolean;
  errors: FieldErrors;
  clearError: (name: string) => void;
}) {
  const timeProps = (key: string) => ({
    name: prefix + key,
    error: errors[prefix + key],
    onChange: () => clearError(prefix + key),
  });
  return <>
    <PayrollTimeField label="Work starts" {...timeProps("start")} initialTime="08:00" required={!optional} />
    <PayrollTimeField label="Work ends" {...timeProps("end")} initialTime="17:00" required={!optional} />
    <PayrollWageField label="Builder (Rp)" name={prefix + "tukang"} required={!optional}
      error={errors[prefix + "tukang-display"]} onChange={() => clearError(prefix + "tukang-display")} />
    <PayrollWageField label="Laborer (Rp)" name={prefix + "buruh"} required={!optional}
      error={errors[prefix + "buruh-display"]} onChange={() => clearError(prefix + "buruh-display")} />
    <div className="payroll-break-fields">
      <PayrollTimeField label="Break starts" {...timeProps("breakStart")} initialTime="12:00" />
      <PayrollTimeField label="Break ends" {...timeProps("breakEnd")} initialTime="13:00" />
    </div>
  </>;
}

export function PayrollForm({ today }: { today: string }) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [holidays, setHolidays] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  const [items, setItems] = useState<AttendanceScanRow[]>([]);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [savingCorrections, setSavingCorrections] = useState(false);
  const [savedCorrectionCount, setSavedCorrectionCount] = useState(0);
  const payrollForm = useRef<HTMLFormElement>(null);
  const correctionDialog = useRef<HTMLDialogElement>(null);
  const correctionResultDialog = useRef<HTMLDialogElement>(null);
  const pendingExport = useRef<PayrollExport | null>(null);
  const locked = busy || savingCorrections;
  const yesterday = shiftDate(today, -1);
  const invalidStartDate = startDate > yesterday;
  const minEndDate = startDate ? shiftDate(startDate, 1) : undefined;
  const noEndDateAvailable = startDate === yesterday;
  const endDateTooEarly = !!endDate && endDate <= startDate;
  const endDateTooLate = endDate > yesterday;
  const dates = invalidStartDate || endDateTooEarly || endDateTooLate ? [] : daysBetween(startDate, endDate);
  const periodError = noEndDateAvailable ? "Select an earlier start date to choose an end date."
    : endDateTooLate ? "End date must be yesterday or earlier."
    : !invalidStartDate && endDateTooEarly ? "End date must be after the start date."
    : !invalidStartDate && startDate && endDate && !dates.length ? "Select a payroll period of 2 to 7 days." : undefined;
  const savedCorrectionMessage = `${savedCorrectionCount} ${savedCorrectionCount === 1 ? "correction" : "corrections"} saved.`;

  function clearFieldError(name: string) {
    setFieldErrors((previous) => {
      if (!previous[name]) return previous;
      const next = { ...previous };
      delete next[name];
      return next;
    });
  }

  async function downloadPayroll(exportRequest: PayrollExport, skipCorrections = false) {
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/admin/payroll/export${skipCorrections ? "?skipCorrections=true" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: exportRequest.body,
      });
      if (!response.ok) {
        const result = await response.json();
        if (response.status === 409 && !skipCorrections) {
          setItems(result.items);
          pendingExport.current = exportRequest;
          correctionDialog.current?.showModal();
        } else setError(result.error ?? "Payroll could not be generated.");
        return;
      }
      setItems([]);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = exportRequest.filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("Payroll could not be generated. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    const formElement = event.currentTarget;
    const errors: FieldErrors = {};
    for (const input of formElement.querySelectorAll<HTMLInputElement>("input[name]")) {
      if (input.validity.valueMissing) {
        errors[input.name] = input.type === "date" ? "Select a date."
          : input.inputMode === "numeric" ? "Enter an amount in rupiah." : "Enter a time.";
      } else if (input.validity.patternMismatch) {
        errors[input.name] = "Enter a time in HH:mm format.";
      }
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length || !dates.length) {
      setError("");
      requestAnimationFrame(() => formElement.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus());
      return;
    }
    const form = new FormData(formElement);
    setSavedCorrectionCount(0);
    const holidayDates = dates.filter((date) => holidays.includes(date));
    function rules(prefix: string, universal = false) {
      const value = (key: string) => String(form.get(prefix + key) ?? "");
      const startTime = value("start");
      const endTime = value("end");
      const breakStart = value("breakStart");
      const breakEnd = value("breakEnd");
      const breaks = breakStart || breakEnd ? [{ startTime: breakStart, endTime: breakEnd }] : [];
      const tukang = value("tukang");
      const buruh = value("buruh");
      return {
        ...(startTime && { startTime }), ...(endTime && { endTime }),
        ...((universal || startTime || endTime || breaks.length) && { breaks }),
        ...((tukang || buruh) && { wages: { ...(tukang && { tukang: Number(tukang) }), ...(buruh && { buruh: Number(buruh) }) } }),
      };
    }

    void downloadPayroll({
      filename: `payroll-${startDate}-${endDate}.pdf`,
      body: JSON.stringify({
        startDate, endDate, holidays: holidayDates, universal: rules("", true),
        overrides: Object.fromEntries(dates.filter((date) => custom.includes(date) && !holidays.includes(date))
          .map((date) => [date, rules(date + "-")])),
      }),
    });
  }

  return <>
    <form ref={payrollForm} onSubmit={generate} className="payroll-rule-form" aria-busy={busy} noValidate>
      <fieldset className="payroll-panel" disabled={locked} aria-labelledby="payroll-period-title">
        <div className="correction-heading"><h2 id="payroll-period-title">Payroll period</h2></div>
        <div className="payroll-date-fields">
          <CalendarField name="startDate" label="Start date" placeholder="Enter start date"
            max={yesterday} disabled={locked}
            error={fieldErrors.startDate || (invalidStartDate ? "Start date must be yesterday or earlier." : undefined)}
            onChange={(value) => { clearFieldError("startDate"); setStartDate(value); setItems([]); setError(""); setSavedCorrectionCount(0); }} />
          <CalendarField name="endDate" label="End date" placeholder="Enter end date"
            min={minEndDate} max={yesterday} disabled={locked || !startDate || invalidStartDate || noEndDateAvailable}
            onChange={(value) => { clearFieldError("endDate"); setEndDate(value); setItems([]); setError(""); setSavedCorrectionCount(0); }}
            error={fieldErrors.endDate || periodError} />
        </div>
      </fieldset>
      <fieldset className="payroll-panel payroll-rule-fields" disabled={locked} aria-labelledby="payroll-rules-title">
        <div className="correction-heading"><h2 id="payroll-rules-title">Universal rules</h2></div>
        <DayFields prefix="" errors={fieldErrors} clearError={clearFieldError} />
      </fieldset>
      {!!dates.length && <section className="payroll-panel" aria-labelledby="payroll-days-title">
        <div className="correction-heading"><h2 id="payroll-days-title">Daily settings</h2></div>
        {dates.map((date) => {
          const isHoliday = holidays.includes(date);
          const isCustom = custom.includes(date);
          return <fieldset key={date} className="payroll-day payroll-rule-fields" disabled={locked} aria-labelledby={`payroll-day-${date}`}>
            <div className="correction-heading">
              <h3 id={`payroll-day-${date}`}>{formatPayrollDate(date)}</h3>
              <div className="payroll-day-actions">
                <label><input type="checkbox" checked={isHoliday} onChange={(event) => {
                  setHolidays((previous) => event.target.checked ? [...previous, date] : previous.filter((value) => value !== date));
                  setItems([]);
                  setError("");
                  setSavedCorrectionCount(0);
                }} /> Libur</label>
                {!isHoliday && <button type="button" className="button button-secondary"
                  onClick={() => setCustom((previous) => isCustom ? previous.filter((value) => value !== date) : [...previous, date])}>
                  {isCustom ? "Reset to universal" : "Customize"}
                </button>}
              </div>
            </div>
            {!isHoliday && isCustom && <>
              <p className="payroll-rule-hint">When changing work hours, enter the break for this date. Leave both break times empty for no break.</p>
              <DayFields prefix={date + "-"} optional errors={fieldErrors} clearError={clearFieldError} />
            </>}
          </fieldset>;
        })}
      </section>}
      <div className="payroll-submit">
        <button className="button button-primary" disabled={locked}>{busy ? "Generating…" : "Generate Payroll"}</button>
        {error && <p className="auth-feedback auth-error" role="alert">{error}</p>}
      </div>
    </form>
    <dialog ref={correctionDialog} className="payroll-time-dialog" aria-labelledby="payroll-review-title"
      onClose={() => { pendingExport.current = null; }}>
      <h3 id="payroll-review-title">Review attendance corrections?</h3>
      <p className="payroll-rule-hint">
        Some workdays have missing or invalid clock times. If you skip, those days will count as Absent in this PDF only.
      </p>
      <div className="payroll-time-actions">
        <button type="button" className="button button-secondary" onClick={() => {
          const exportRequest = pendingExport.current;
          if (!exportRequest || locked) return;
          correctionDialog.current?.close();
          void downloadPayroll(exportRequest, true);
        }}>Skip and download PDF</button>
        <button type="button" className="button button-primary" autoFocus onClick={() => {
          correctionDialog.current?.close();
          document.getElementById("payroll-corrections-title")?.focus();
        }}>Review corrections</button>
      </div>
    </dialog>
    {!!items.length && <ResolveAttendanceList rows={items} formatDate={formatPayrollDate}
      disabled={busy} saving={savingCorrections} setSaving={(saving) => {
        setSavingCorrections(saving);
        if (saving) setSavedCorrectionCount(0);
      }}
      onSaved={(keys) => {
        setItems((previous) => previous.filter((row) => !keys.has(`${row.worker_id}/${row.work_date}`)));
        setSavedCorrectionCount(keys.size);
        correctionResultDialog.current?.showModal();
      }} />}
    <dialog ref={correctionResultDialog} className="payroll-time-dialog" aria-labelledby="payroll-correction-result-title"
      aria-describedby="payroll-correction-result-message">
      <h3 id="payroll-correction-result-title">Attendance correction results</h3>
      <p id="payroll-correction-result-message" className={`auth-feedback ${savedCorrectionCount > 0 ? "auth-success" : "auth-error"}`}>
        {savedCorrectionCount > 0 ? savedCorrectionMessage : "No corrections were saved. Check the correction list for errors."}
      </p>
      {items.length > 0 && <p className="payroll-rule-hint">
        {items.length} {items.length === 1 ? "attendance record still needs" : "attendance records still need"} attention.
      </p>}
      <div className="payroll-time-actions">
        <button type="button" className="button button-secondary" onClick={() => correctionResultDialog.current?.close()}>Close</button>
        <button type="button" className="button button-primary" disabled={locked} onClick={() => {
          correctionResultDialog.current?.close();
          payrollForm.current?.requestSubmit();
        }}>Continue to Generate Payroll</button>
      </div>
    </dialog>
    {savedCorrectionCount > 0 && <p className="auth-feedback auth-success pending-attendance-feedback" role="status">
      {savedCorrectionMessage}
    </p>}
  </>;
}
