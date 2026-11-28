import Link from "next/link";
import { requireAdmin } from "@/lib/auth/guards";
import { SiteSettingsForm } from "@/components/admin/site-settings-form";

export default async function AdminSettingsPage() {
  const { client } = await requireAdmin();
  const { data: sites } = await client.from("site_config_versions").select("site_name,effective_from,effective_to,timezone,allowed_radius_meters,max_gps_accuracy_meters").order("effective_from", { ascending: false }).limit(10);
  const { data: schedules } = await client.from("schedule_versions").select("starts_at_local,ends_at_local,scheduled_payable_minutes,effective_from,effective_to").order("effective_from", { ascending: false }).limit(10);
  const { data: wages } = await client.from("wage_rate_versions").select("worker_type,daily_wage_rupiah,effective_from,effective_to").is("worker_id", null).order("effective_from", { ascending: false }).limit(20);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <main className="admin-page">
    <header className="admin-header"><Link className="wordmark" href="/admin/settings"><span className="wordmark-mark" aria-hidden="true">W</span><span>WORKFORCE <span className="wordmark-light">ATTENDANCE</span></span></Link><nav aria-label="Administrator"><Link className="nav-link" href="/admin/registrations">Registrations</Link><Link className="nav-link" href="/admin/attendance">Attendance</Link><Link className="nav-link" href="/admin/payroll">Payroll</Link></nav></header>
    <section className="admin-content" aria-labelledby="settings-title"><p className="auth-kicker">Administrator</p><h1 id="settings-title">Site, schedule & wages</h1><p className="admin-intro">New settings take effect on the selected date. Existing attendance keeps its saved configuration snapshots.</p>
      <SiteSettingsForm today={today} />
      {sites?.length ? <section className="settings-history"><h2>Saved site settings</h2><ul>{sites.map((site, i) => <li key={`${site.effective_from}-${i}`}><strong>{site.site_name}</strong> · {site.effective_from}{site.effective_to ? `–${site.effective_to}` : " onward"} · {site.timezone} · {site.allowed_radius_meters} m radius / {site.max_gps_accuracy_meters} m accuracy</li>)}</ul><h2>Schedules and rates</h2><ul>{(schedules ?? []).map((schedule, i) => <li key={`${schedule.effective_from}-${i}`}>{schedule.effective_from} · {schedule.starts_at_local}–{schedule.ends_at_local} · {schedule.scheduled_payable_minutes} payable minutes</li>)}{(wages ?? []).map((wage, i) => <li key={`${wage.worker_type}-${wage.effective_from}-${i}`}>{wage.worker_type}: Rp {Number(wage.daily_wage_rupiah).toLocaleString("id-ID")} per day · from {wage.effective_from}</li>)}</ul></section> : <div className="admin-empty-state"><h2>No settings saved</h2><p>Attendance actions remain disabled until the site and wages are configured.</p></div>}
    </section>
  </main>;
}
