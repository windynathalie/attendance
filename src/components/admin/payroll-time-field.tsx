import { useId, useRef, useState } from "react";
import { FieldError } from "@/components/ui/field-error";

const timePattern = "(?:[01][0-9]|2[0-3]):[0-5][0-9]";
const completeTime = new RegExp(`^${timePattern}$`);

export function PayrollTimeField({ name, label, initialTime, required, disabled, error, value: controlledValue, onChange }: {
  name?: string;
  label: string;
  initialTime: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [localValue, setLocalValue] = useState(initialTime);
  const value = controlledValue ?? localValue;
  const [editingWithKeyboard, setEditingWithKeyboard] = useState(false);
  const [draft, setDraft] = useState(initialTime);
  const [part, setPart] = useState<"hour" | "minute">("hour");
  const [hour, minute] = draft.split(":");
  const selected = part === "hour" ? hour : minute;

  function updateValue(nextValue: string) {
    if (controlledValue === undefined) setLocalValue(nextValue);
    onChange?.(nextValue);
  }

  function showSelectedOption(nextPart: "hour" | "minute") {
    setPart(nextPart);
    requestAnimationFrame(() => {
      dialog.current?.querySelector('.payroll-time-options button[aria-pressed="true"]')
        ?.scrollIntoView?.({ block: "nearest" });
    });
  }

  function openPicker() {
    setEditingWithKeyboard(false);
    setDraft(completeTime.test(value) ? value : initialTime);
    showSelectedOption("hour");
    dialog.current?.showModal();
  }

  return <div className="form-field">
    <label htmlFor={id}>{label}</label>
    <div className={`calendar-field-control payroll-time-control${editingWithKeyboard ? " is-keyboard-editing" : ""}`}>
      <span className={value ? undefined : "calendar-field-placeholder"} aria-hidden="true">{value || initialTime}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </svg>
      <input id={id} name={name} type="text" value={value} required={required} disabled={disabled}
        aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
        placeholder={initialTime} pattern={timePattern} title="Enter time in HH:mm format" autoComplete="off"
        aria-haspopup="dialog" aria-controls={`${id}-picker`}
        onClick={openPicker}
        onBlur={() => setEditingWithKeyboard(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPicker();
          }
        }}
        onChange={(event) => {
          setEditingWithKeyboard(true);
          updateValue(event.currentTarget.value);
        }} />
    </div>
    {error && <FieldError id={`${id}-error`} message={error} />}
    <dialog id={`${id}-picker`} ref={dialog} className="payroll-time-dialog" aria-labelledby={`${id}-picker-title`}>
      <h3 id={`${id}-picker-title`}>{label}</h3>
      <div className="payroll-time-parts">
        <button type="button" aria-pressed={part === "hour"} onClick={() => showSelectedOption("hour")}><span>Hour</span>{hour}</button>
        <button type="button" aria-pressed={part === "minute"} onClick={() => showSelectedOption("minute")}><span>Minute</span>{minute}</button>
      </div>
      <div key={part} className="payroll-time-options" role="group" aria-label={part === "hour" ? "Hours" : "Minutes"}>
        {Array.from({ length: part === "hour" ? 24 : 60 }, (_, index) => {
          const option = String(index).padStart(2, "0");
          return <button type="button" key={option} aria-pressed={option === selected}
            onClick={() => setDraft(part === "hour" ? `${option}:${minute}` : `${hour}:${option}`)}>{option}</button>;
        })}
      </div>
      <div className="payroll-time-actions">
        <button type="button" className="button button-secondary" onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="button button-primary" onClick={() => {
          updateValue(draft);
          dialog.current?.close();
        }}>Set time</button>
      </div>
    </dialog>
  </div>;
}
