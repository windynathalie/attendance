import Link from "next/link";
import { BuildPayrollForm, LockPayrollForm } from "@/components/admin/payroll-actions";
import { requireAdmin } from "@/lib/auth/guards";

type Props = { searchParams: Promise<{ periodId?: string }> };

export default async function PayrollPage({ searchParams }: Props) {
  const { client } = await requireAdmin();
  const { periodId } = await searchParams;
  const { data: periods } = await client.from("payroll_periods").select("id,site_timezone,starts_on,ends_on,version,status,locked_at").order("starts_on", { ascending: false }).limit(20);
  const selected = periods?.find((period) => period.id === periodId) ?? periods?.[0] ?? null;
  const { count: activeWorkers } = await client.from("workers").select("id", { count: "exact", head: true }).eq("status", "active");
  const { count: pendingCount } = await client.from("attendance_days").select("id", { count: "exact", head: true }).eq("status", "pending_review");
  const { count: missingCount } = await client.from("attendance_days").select("id", { count: "exact", head: true }).in("status", ["in_progress", "forgotten"]);
  const { data: lines } = selected ? await client.from("payroll_lines").select("id,worker_id,work_date,worker_name_snapshot,worker_type_snapshot,payable_seconds,daily_wage_rupiah,earned_rupiah").eq("payroll_period_id", selected.id).order("worker_name_snapshot") : { data: [] };
  const total = (lines ?? []).reduce((sum, line) => sum + BigInt(line.earned_rupiah), 0n);
  const builderCount = lines?.filter((line) => line.worker_type_snapshot === "builder").length ?? 0;
  const laborerCount = lines?.filter((line) => line.worker_type_snapshot === "laborer").length ?? 0;
  const todayInSiteZone = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const monday = new Date(`${todayInSiteZone}T12:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const weekStart = monday.toISOString().slice(0,10);

  return <main className="admin-page">
    <header className="admin-header"><Link className="wordmark" href="/admin/payroll"><span className="wordmark-mark" aria-hidden="true">W</span><span>WORKFORCE <span className="wordmark-light">ATTENDANCE</span></span></Link><nav aria-label="Administrator"><Link className="nav-link" href="/admin/registrations">Registrations</Link><Link className="nav-link" href="/admin/attendance">Attendance</Link><Link className="nav-link" href="/admin/settings">Settings</Link></nav></header>
    <section className="admin-content" aria-labelledby="payroll-title"><p className="auth-kicker">Administrator</p><h1 id="payroll-title">Weekly payroll</h1><p className="admin-intro">Payroll includes approved records only. Building a week freezes the attendance lines for that period; locking marks it final.</p>
      <div className="payroll-kpis"><div><span>Active workers</span><strong>{activeWorkers ?? 0}</strong></div><div><span>Awaiting review</span><strong>{pendingCount ?? 0}</strong></div><div><span>Missing clock-out</span><strong>{missingCount ?? 0}</strong></div></div>
      <BuildPayrollForm weekStart={weekStart} />
      {periods?.length ? <div className="payroll-periods"><h2>Saved periods</h2><ul>{periods.map((period) => <li key={period.id}><Link href={`/admin/payroll?periodId=${period.id}`}>{period.starts_on} to {period.ends_on} · v{period.version} · {period.status}</Link></li>)}</ul></div> : null}
      {selected && <section className="payroll-detail" aria-labelledby="period-title"><div className="admin-title-row"><div><h2 id="period-title">{selected.starts_on} to {selected.ends_on} · version {selected.version}</h2><p className="admin-intro">Timezone: {selected.site_timezone} · {selected.status}</p></div><strong className="payroll-total">Rp {total.toLocaleString("id-ID")}</strong></div>
        <p className="payroll-summary">{lines?.length ?? 0} approved attendance days · {new Set(lines?.map((line) => line.worker_id)).size} unique attendees · {builderCount} Builder days · {laborerCount} Laborer days</p>
        <div className="payroll-table-wrap"><table><thead><tr><th>Worker</th><th>Date</th><th>Category</th><th>Payable hours</th><th>Daily rate</th><th>Earned</th></tr></thead><tbody>{lines?.map((line) => <tr key={line.id}><td>{line.worker_name_snapshot}</td><td>{line.work_date}</td><td>{line.worker_type_snapshot}</td><td>{(line.payable_seconds / 3600).toFixed(2)}</td><td>Rp {Number(line.daily_wage_rupiah).toLocaleString("id-ID")}</td><td>Rp {Number(line.earned_rupiah).toLocaleString("id-ID")}</td></tr>)}{!lines?.length && <tr><td colSpan={6}>No approved attendance in this period.</td></tr>}</tbody></table></div>
        {selected.status === "open" ? <LockPayrollForm periodId={selected.id} /> : <p className="payroll-locked">Locked {selected.locked_at ? new Date(selected.locked_at).toLocaleString("en-GB", { timeZone: selected.site_timezone }) : ""}. <a href={`/admin/payroll/export?periodId=${selected.id}`}>Download CSV</a></p>}
      </section>}
    </section>
  </main>;
}
