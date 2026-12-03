"use client";

import { useId, useState } from "react";
import { FieldError } from "@/components/ui/field-error";

const calendarDate = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit", month: "long", year: "numeric", timeZone: "UTC",
});

export function CalendarField({ name, label, placeholder, mode = "date", min, max, disabled, error, onChange }: {
  name: string;
  label: string;
  placeholder: string;
  mode?: "date" | "datetime-local";
  min?: string;
  max?: string;
  disabled?: boolean;
  error?: string;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const [value, setValue] = useState("");
  const [editingWithKeyboard, setEditingWithKeyboard] = useState(false);
  const [date, time] = value.split("T");
  const formatted = date ? calendarDate.format(new Date(`${date}T00:00:00Z`)) : placeholder;

  return <div className="form-field calendar-field">
    <label htmlFor={id}>{label}</label>
    <div className={`calendar-field-control${editingWithKeyboard ? " is-keyboard-editing" : ""}`}>
      <span className={value ? undefined : "calendar-field-placeholder"} aria-hidden="true">
        {formatted}{time && `, ${time}`}
      </span>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="6" width="16" height="14" rx="2" />
        <path d="M8 4v4m8-4v4M4 11h16" />
      </svg>
      <input id={id} name={name} type={mode} min={min} max={max} required disabled={disabled} value={value}
        aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => { setValue(event.currentTarget.value); onChange?.(event.currentTarget.value); }}
        onBlur={() => setEditingWithKeyboard(false)}
        onKeyDown={(event) => { if (event.key !== "Tab") setEditingWithKeyboard(true); }}
        onClick={(event) => {
          try { event.currentTarget.showPicker?.(); } catch { /* The native input remains available. */ }
        }} />
    </div>
    {error && <FieldError id={`${id}-error`} message={error} />}
  </div>;
}
