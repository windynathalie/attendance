import Link from "next/link";
import { requireAdmin } from "@/lib/auth/guards";
import { AttendanceReviewForm } from "@/components/admin/attendance-review-form";

export default async function AdminAttendancePage() {
  const { client } = await requireAdmin();
  const { data, error } = await client.from("attendance_days")
    .select("id, work_date, status, clock_in_at, clock_out_at, actual_elapsed_seconds, counted_payable_seconds, earned_rupiah, below_minimum, workers(full_name,normalized_email), attendance_events(event_kind,latitude,longitude,gps_accuracy_meters,distance_from_site_meters,photo_object_key,validation_result)")
    .eq("status", "pending_review").order("work_date", { ascending: true }).limit(100);

  const records = await Promise.all((data ?? []).map(async (row) => {
    const events = await Promise.all((row.attendance_events ?? []).map(async (event) => {
      if (event.validation_result !== "accepted" || !event.photo_object_key) return { ...event, signedUrl: null };
      const { data: signed } = await client.storage.from("attendance-evidence").createSignedUrl(event.photo_object_key, 300);
      return { ...event, signedUrl: signed?.signedUrl ?? null };
    }));
    const worker = row.workers as unknown as { full_name: string; normalized_email: string } | null;
    return { ...row, worker, attendance_events: events };
  }));

  return <main className="admin-page">
    <header className="admin-header">
      <Link className="wordmark" href="/admin/attendance"><span className="wordmark-mark" aria-hidden="true">W</span><span>WORKFORCE <span className="wordmark-light">ATTENDANCE</span></span></Link>
      <nav aria-label="Administrator"><Link className="nav-link" href="/admin/registrations">Registrations</Link><Link className="nav-link" href="/admin/payroll">Payroll</Link><Link className="nav-link" href="/admin/settings">Settings</Link><Link className="nav-link" href="/worker">Worker view</Link></nav>
    </header>
    <section className="admin-content" aria-labelledby="attendance-title">
      <p className="auth-kicker">Administrator</p>
      <div className="admin-title-row"><div><h1 id="attendance-title">Attendance review</h1><p className="admin-intro">Review accepted clock-in and clock-out evidence. Photos expire from the page after five minutes.</p></div><span className="admin-count">{records.length} awaiting review</span></div>
      {error ? <p className="auth-feedback auth-error" role="alert">Attendance review could not be loaded. Refresh to try again.</p> : records.length ? <ul className="registration-list">
        {records.map((row) => <li className="attendance-review-card" key={row.id}>
          <div className="registration-identity"><h2>{row.worker?.full_name ?? "Worker"}</h2>
            <p>{row.work_date} · {row.worker?.normalized_email}</p>
            <p>Clock in {new Date(row.clock_in_at).toLocaleString("en-GB", { timeZone: "Asia/Jakarta" })} WIB<br />Clock out {row.clock_out_at ? new Date(row.clock_out_at).toLocaleString("en-GB", { timeZone: "Asia/Jakarta" }) : "Missing"}</p>
            <p>{((row.counted_payable_seconds ?? 0) / 3600).toFixed(2)} payable hours · Rp {(row.earned_rupiah ?? 0).toLocaleString("id-ID")}{row.below_minimum ? " · Below schedule minimum" : ""}</p>
          </div>
          <div className="review-evidence"><h3>Evidence and location checks</h3>{row.attendance_events.map((event, index) => <div className="evidence-item" key={`${event.event_kind}-${index}`}>
            <p>{event.event_kind.replace("_", " ")} · {event.validation_result} · {Math.round(event.distance_from_site_meters ?? 0)} m from site · GPS ±{Math.round(event.gps_accuracy_meters ?? 0)} m</p>
            {event.signedUrl && <a href={event.signedUrl} target="_blank" rel="noreferrer">Open private photo (5 minute link)</a>}
          </div>)}<AttendanceReviewForm attendanceDayId={row.id} /></div>
        </li>)}
      </ul> : <div className="admin-empty-state"><span className="admin-empty-mark" aria-hidden="true">✓</span><h2>Nothing needs review</h2><p>Completed attendance will appear here.</p></div>}
    </section>
  </main>;
}
