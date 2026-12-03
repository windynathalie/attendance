import { useEffect, useRef, type ReactNode } from "react";

export function AttendanceSelectionCheckbox({ checked, mixed = false, disabled, onChange, children }: {
  checked: boolean; mixed?: boolean; disabled: boolean; onChange: (checked: boolean) => void; children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (input.current) input.current.indeterminate = mixed; }, [mixed]);
  return <label className="pending-attendance-choice">
    <input ref={input} type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    {children}
  </label>;
}
