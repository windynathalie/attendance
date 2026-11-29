import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { redirect } from "next/navigation";
import { signOutAndRedirect } from "@/app/actions/logout";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { describeWorkerStatus, type WorkerLifecycleStatus } from "@/lib/auth/worker-status";
import { ServerClock } from "@/components/attendance/server-clock";
import { AdminQuickAccess } from "@/components/admin/admin-quick-access";
import { WorkerAttendanceActions } from "@/components/attendance/worker-attendance-actions";
import { dateInTimeZone, timeZoneLabel } from "@/lib/dates/site-local";

const workerStatuses = new Set<WorkerLifecycleStatus>([
  "pending",
  "active",
  "rejected",
  "deactivated",
  "deleted",
]);

type WorkerHomePageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function WorkerHomePage({ searchParams }: WorkerHomePageProps) {
  const { error: pageError } = await searchParams;
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    return <Unavailable message="Account status is temporarily unavailable. Try again later." />;
  }

  const { data: claimsData, error: authError } = await supabase.auth.getClaims();
  const authUserId = claimsData?.claims?.sub;
  if (authError || typeof authUserId !== "string") redirect("/login");

  const { data: worker, error } = await supabase
    .from("workers")
    .select("id, full_name, status, worker_type")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (error || !worker || !workerStatuses.has(worker.status as WorkerLifecycleStatus)) {
    return <Unavailable message="We could not load your registration status. Contact the site administrator if this continues." />;
  }

  const status = describeWorkerStatus(worker.status as WorkerLifecycleStatus);
  const { data: siteContextRows } = status.canAttend
    ? await supabase.rpc("worker_get_site_context")
    : { data: [] };
  const siteContext = siteContextRows?.[0] as { site_name: string; timezone: string } | undefined;
  const siteTimezone = siteContext?.timezone;
  const serverNow = new Date();
  const today = siteTimezone ? dateInTimeZone(serverNow, siteTimezone) : null;
  const weekStart = today ? daysBefore(today, 6) : null;
  const { data: attendanceHistory } = status.canAttend && weekStart && today
    ? await supabase.from("attendance_days")
      .select("id, work_date, status, clock_in_at, clock_out_at, counted_payable_seconds, earned_rupiah, rejection_reason")
      .eq("worker_id", worker.id).gte("work_date", weekStart).lte("work_date", today)
      .order("work_date", { ascending: false }).limit(7)
    : { data: [] };
  const { data: categoryHistory } = status.canAttend
    ? await supabase.from("worker_category_history").select("worker_type,effective_from,effective_to")
      .eq("worker_id", worker.id).order("effective_from", { ascending: false })
    : { data: [] };
  const currentWorkerType = today
    ? categoryHistory?.find((entry) => entry.effective_from <= today && (!entry.effective_to || entry.effective_to > today))?.worker_type ?? worker.worker_type
    : worker.worker_type;
  const category = currentWorkerType === "builder" ? "Builder" : currentWorkerType === "laborer" ? "Laborer" : null;
  const todayRecord = attendanceHistory?.find((entry) => entry.work_date === today);
  const isActive = status.canAttend;
  const statusLabel = worker.status === "active" ? "Active user" : status.label;
  const statusDescription = worker.status === "active" ? "Your account is active for attendance." : status.description;

  return (
    <main className={`worker-home${worker.status === "pending" ? " is-pending" : ""}`}>
      {(worker.status === "pending" || isActive) && <AdminQuickAccess isWorker />}
      {worker.status !== "pending" && <header className={`worker-home-header${isActive ? " is-active" : ""}`}>
        {isActive ? category && <span className={`worker-role-label is-${currentWorkerType}`}>{category}</span> : <>
          <Link className="wordmark" href="/" aria-label="Workforce Attendance home">
            <span className="wordmark-mark"><BrandMark /></span>
            <span>{siteContext?.site_name || "Workforce Attendance"}</span>
          </Link>
          <div className="worker-header-actions">
            {category && <span className={`worker-role-label is-${currentWorkerType}`}>{category}</span>}
            <form action={signOutAndRedirect}>
              <button className="button button-secondary button-small" type="submit">Sign out</button>
            </form>
          </div>
        </>}
      </header>}

      <section className="worker-status-panel" aria-labelledby="worker-home-title">
        {pageError === "signout" && (
          <p className="auth-feedback auth-error" role="alert">
            We could not sign you out. Try again or close this browser.
          </p>
        )}
        {isActive ? (
          <>
            <span className="worker-status-chip is-active">Active</span>
            <h1 id="worker-home-title">Welcome, {worker.full_name}</h1>
            {siteTimezone ? <ServerClock initialTime={serverNow.toISOString()} timeZone={siteTimezone} /> : (
              <p className="auth-feedback" role="status">Attendance setup is not complete yet. Contact the site administrator.</p>
            )}
            {siteTimezone && <WorkerAttendanceActions
              hasClockIn={Boolean(todayRecord?.clock_in_at)}
              hasClockOut={Boolean(todayRecord?.clock_out_at)}
              locked={todayRecord?.status === "absent" || todayRecord?.status === "forgotten" || todayRecord?.status === "needs_correction"}
              initialTime={serverNow.toISOString()}
              timeZone={siteTimezone}
            />}
            {todayRecord && siteTimezone && <div className="attendance-current" aria-live="polite">
              <h2>Today’s attendance</h2>
              <span className={`worker-status-chip is-${todayRecord.status}`}>{todayRecord.status.replaceAll("_", " ")}</span>
              <dl className="attendance-time-list">
                <div><dt>Clock In</dt><dd>{todayRecord.clock_in_at ? formatTime(todayRecord.clock_in_at, siteTimezone) : "Not recorded yet"}</dd></div>
                <div><dt>Clock Out</dt><dd>{todayRecord.clock_out_at ? formatTime(todayRecord.clock_out_at, siteTimezone) : "Not recorded yet"}</dd></div>
              </dl>
              {!todayRecord.clock_in_at && todayRecord.status !== "absent" && <p className="attendance-time-error" role="alert">Clock in was not recorded for this day.</p>}
              {!todayRecord.clock_out_at && todayRecord.status === "forgotten" && <p className="attendance-time-error" role="alert">Clock out was not recorded for this day.</p>}
              {todayRecord.status === "needs_correction" && <p className="attendance-time-error" role="alert">The recorded times are out of order. Ask an administrator to correct them.</p>}
              {todayRecord.status === "absent" && <p className="worker-attendance-time-note">This day was marked absent. Contact an administrator if the record needs correction.</p>}
              {todayRecord.rejection_reason && <p>Review note: {todayRecord.rejection_reason}</p>}
            </div>}
            <section className="attendance-history" aria-labelledby="history-title">
              <h2 id="history-title">Recent Attendance · Last 7 Days</h2>
              {attendanceHistory?.length ? <ul>{attendanceHistory.map((entry) => (
                <li key={entry.id}>
                  <strong className="attendance-history-date">{formatDate(entry.work_date, siteTimezone ?? "UTC")}</strong>
                  <span className={`worker-status-chip is-${entry.status}`}>{entry.status.replaceAll("_", " ")}</span>
                  <span><strong>Clock In:</strong> {entry.clock_in_at ? formatTime(entry.clock_in_at, siteTimezone ?? "UTC") : "Not recorded"}</span>
                  <span><strong>Clock Out:</strong> {entry.clock_out_at ? formatTime(entry.clock_out_at, siteTimezone ?? "UTC") : "Not recorded"}</span>
                  {!entry.clock_in_at && entry.status !== "absent" && <p className="attendance-time-error" role="alert">Clock in was not recorded.</p>}
                  {!entry.clock_out_at && entry.status !== "absent" && today && entry.work_date < today && <p className="attendance-time-error" role="alert">Clock out was not recorded.</p>}
                  {entry.status === "needs_correction" && <p className="attendance-time-error" role="alert">The recorded times are out of order and need admin correction.</p>}
                </li>
              ))}</ul> : <p>No attendance records in the last 7 days.</p>}
            </section>
          </>
        ) : (
          <>
            <p className="auth-kicker">Worker account</p>
            <h1 id="worker-home-title">Welcome, {worker.full_name}</h1>
            <div className="worker-status-badge">
              <span className="status-dot" aria-hidden="true" />
              <span>{statusLabel}</span>
            </div>
            <p className="worker-status-description">{statusDescription}</p>
          </>
        )}
      </section>
    </main>
  );
}

function daysBefore(date: string, days: number) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() - days);
  return result.toISOString().slice(0, 10);
}

function formatTime(value: string, timeZone: string) {
  const date = new Date(value);
  return `${date.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" })} ${timeZoneLabel(date, timeZone)}`;
}

function formatDate(value: string, timeZone: string) {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function Unavailable({ message }: { message: string }) {
  return (
    <main className="worker-home">
      <header className="worker-home-header">
        <Link className="wordmark" href="/">
          <span className="wordmark-mark"><BrandMark /></span>
          <span>Workforce Attendance</span>
        </Link>
      </header>
      <section className="worker-status-panel" aria-labelledby="worker-home-title">
        <p className="auth-kicker">Account status</p>
        <h1 id="worker-home-title">Your status is not available</h1>
        <p className="worker-status-description">{message}</p>
        <Link className="button button-secondary" href="/login">Return to sign in</Link>
      </section>
    </main>
  );
}
