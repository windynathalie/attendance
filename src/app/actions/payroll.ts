"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guards";

export type PayrollActionState = { error: string } | null;

export async function buildPayroll(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const startsOn = formData.get("startsOn");
  if (typeof startsOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) return { error: "Choose a valid Monday." };
  const date = new Date(`${startsOn}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== startsOn || date.getUTCDay() !== 1) return { error: "Payroll weeks start on Monday." };
  let client;
  try { ({ client } = await requireAdmin()); } catch { return { error: "Administrator access is required." }; }
  const { data, error } = await client.rpc("admin_build_payroll_period", { p_starts_on: startsOn });
  if (error || typeof data !== "string") return { error: "Payroll could not be built. Verify the site timezone and week, then retry." };
  redirect(`/admin/payroll?periodId=${encodeURIComponent(data)}`);
}

export async function lockPayroll(_state: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const periodId = formData.get("periodId");
  if (typeof periodId !== "string" || !/^[0-9a-f-]{36}$/i.test(periodId)) return { error: "Choose a valid payroll period." };
  let client;
  try { ({ client } = await requireAdmin()); } catch { return { error: "Administrator access is required." }; }
  const { error } = await client.rpc("admin_lock_payroll_period", { p_period_id: periodId });
  if (error) return { error: "Payroll could not be locked. Refresh and check its current status." };
  revalidatePath("/admin/payroll");
  return null;
}
