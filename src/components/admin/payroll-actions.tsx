"use client";

import { useActionState } from "react";
import { buildPayroll, lockPayroll, type PayrollActionState } from "@/app/actions/payroll";

async function build(state: PayrollActionState, data: FormData) { return buildPayroll(state, data); }
async function lock(state: PayrollActionState, data: FormData) { return lockPayroll(state, data); }

export function BuildPayrollForm({ weekStart }: { weekStart: string }) {
  const [state, action, pending] = useActionState(build, null);
  return <form action={action} className="payroll-build-form"><label className="form-field"><span>Week starts Monday</span><input type="date" name="startsOn" defaultValue={weekStart} required /></label><button className="button button-primary" type="submit" disabled={pending}>{pending ? "Building…" : "Build payroll snapshot"}</button>{state && <p className="auth-feedback auth-error" role="alert">{state.error}</p>}</form>;
}

export function LockPayrollForm({ periodId }: { periodId: string }) {
  const [state, action, pending] = useActionState(lock, null);
  return <form action={action} className="payroll-lock-form"><input type="hidden" name="periodId" value={periodId} /><p>Locking records who locked the payroll and prevents changing its snapshot.</p><button className="button button-primary" type="submit" disabled={pending}>{pending ? "Locking…" : "Lock payroll"}</button>{state && <p className="auth-feedback auth-error" role="alert">{state.error}</p>}</form>;
}
