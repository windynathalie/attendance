import { requireAdmin } from "@/lib/auth/guards";

function csvCell(value: string | number): string {
  let safe = String(value);
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(safe)) safe = `'${safe}`;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const periodId = url.searchParams.get("periodId");
  if (!periodId || !/^[0-9a-f-]{36}$/i.test(periodId)) return new Response("Invalid payroll period", { status: 400 });
  try {
    const { client } = await requireAdmin();
    const { data: period, error } = await client.from("payroll_periods").select("id,starts_on,ends_on,version,status").eq("id", periodId).single();
    if (error || !period || period.status !== "locked") return new Response("A locked payroll period is required", { status: 404 });
    const { data: lines } = await client.from("payroll_lines").select("worker_name_snapshot,worker_type_snapshot,work_date,payable_seconds,daily_wage_rupiah,earned_rupiah").eq("payroll_period_id", period.id).order("worker_name_snapshot");
    const rows = [["Period", `${period.starts_on} to ${period.ends_on} v${period.version}`], ["Worker", "Category", "Work date", "Payable hours", "Daily wage (IDR)", "Earned (IDR)"],
      ...(lines ?? []).map((line) => [line.worker_name_snapshot, line.worker_type_snapshot, line.work_date, (line.payable_seconds / 3600).toFixed(2), line.daily_wage_rupiah, line.earned_rupiah])];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    return new Response(`\uFEFF${csv}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="payroll-${period.starts_on}-v${period.version}.csv"`, "Cache-Control": "no-store" } });
  } catch {
    return new Response("Administrator access required", { status: 401 });
  }
}
