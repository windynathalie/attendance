import { AdminNavigation } from "@/components/admin/admin-navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { AttendanceReviewForm } from "@/components/admin/attendance-review-form";
import { AttendanceTimesCorrectionForm, UpdateAttendanceAbsencesForm } from "@/components/admin/attendance-data-actions";
import { dateInTimeZone, timeZoneLabel } from "@/lib/dates/site-local";

export default async function AdminAttendancePage() {
  const { client } = await requireAdmin();
  const { data: siteConfig } = await client.from("site_config_versions").select("timezone").order("effective_from", { ascending: false }).limit(1).maybeSingle();
  const siteTimezone = siteConfig?.timezone ?? "UTC";
  const today = dateInTimeZone(new Date(), siteTimezone);
  const [reviewResult, absenceResult] = await Promise.all([
    client.from("attendance_days")
    .select("id, work_date, status, clock_in_at, clock_out_at, actual_elapsed_seconds, counted_payable_seconds, earned_rupiah, below_minimum, workers(full_name,normalized_email), attendance_events(event_kind,latitude,longitude,gps_accuracy_meters,distance_from_site_meters,photo_object_key,validation_result)")
      .in("status", ["pending_review", "in_progress", "needs_correction", "forgotten", "approved", "rejected"])
      .order("work_date", { ascending: false }).limit(100),
    client.from("attendance_days")
      .select("id, work_date, status, clock_in_at, clock_out_at, actual_elapsed_seconds, counted_payable_seconds, earned_rupiah, below_minimum, workers(full_name,normalized_email), attendance_events(event_kind,latitude,longitude,gps_accuracy_meters,distance_from_site_meters,photo_object_key,validation_result)")
      .eq("status", "absent").order("work_date", { ascending: false }).limit(30),
  ]);
  const error = reviewResult.error ?? absenceResult.error;
  const data = [...(reviewResult.data ?? []), ...(absenceResult.data ?? [])];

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
    <AdminNavigation />
    <section className="admin-content" aria-labelledby="attendance-title">
      <div className="admin-title-row"><div><h1 id="attendance-title">Attendance</h1><p className="admin-intro">Review submissions, correct recorded times, and mark days with no clock events as absent.</p></div><span className="admin-count">{records.filter((row) => row.status === "pending_review").length} awaiting review</span></div>
      <section className="attendance-data-update" aria-labelledby="attendance-update-title">
        <div><h2 id="attendance-update-title">Update attendance data</h2><p>At the end of the day, mark active workers with no clock-in or clock-out as absent. Existing clock records are kept.</p></div>
        <UpdateAttendanceAbsencesForm workDate={today} />
      </section>
      {error ? <p className="auth-feedback auth-error" role="alert">Attendance review could not be loaded. Refresh to try again.</p> : records.length ? <ul className="registration-list">
        {records.map((row) => <li className="attendance-review-card" key={row.id}>
          <div className="registration-identity"><h2>{row.worker?.full_name ?? "Worker"}</h2>
            <p>{row.work_date} · {row.worker?.normalized_email}</p>
            <span className={`worker-status-chip is-${row.status}`}>{row.status.replaceAll("_", " ")}</span>
            <p>Clock in {row.clock_in_at ? formatTimestamp(row.clock_in_at, siteTimezone) : "Missing"}<br />Clock out {row.clock_out_at ? formatTimestamp(row.clock_out_at, siteTimezone) : "Missing"}</p>
            <p>{((row.counted_payable_seconds ?? 0) / 3600).toFixed(2)} payable hours · Rp {(row.earned_rupiah ?? 0).toLocaleString("id-ID")}{row.below_minimum ? " · Below schedule minimum" : ""}</p>
          </div>
          <div className="review-evidence">
            {row.attendance_events.length > 0 && <><h3>Evidence and location checks</h3>{row.attendance_events.map((event, index) => <div className="evidence-item" key={`${event.event_kind}-${index}`}>
              <p>{event.event_kind.replace("_", " ")} · {event.validation_result} · {Math.round(event.distance_from_site_meters ?? 0)} m from site · GPS ±{Math.round(event.gps_accuracy_meters ?? 0)} m</p>
              {event.signedUrl && <a href={event.signedUrl} target="_blank" rel="noreferrer">Open private photo (5 minute link)</a>}
            </div>)}</>}
            <AttendanceTimesCorrectionForm attendanceDayId={row.id} clockIn={formatLocalInput(row.clock_in_at, siteTimezone)} clockOut={formatLocalInput(row.clock_out_at, siteTimezone)} />
            {row.status === "pending_review" && <AttendanceReviewForm attendanceDayId={row.id} />}
          </div>
        </li>)}
      </ul> : <div className="admin-empty-state"><span className="admin-empty-mark" aria-hidden="true">✓</span><h2>No attendance records need attention</h2><p>Submissions and absence records will appear here.</p></div>}
    </section>
  </main>;
}

function formatTimestamp(value: string, timeZone: string) {
  const date = new Date(value);
  return `${date.toLocaleString("en-GB", { timeZone, dateStyle: "medium", timeStyle: "short" })} ${timeZoneLabel(date, timeZone)}`;
}

function formatLocalInput(value: string | null, timeZone: string) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}
