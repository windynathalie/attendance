import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAndRedirect } from "@/app/actions/logout";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { describeWorkerStatus, type WorkerLifecycleStatus } from "@/lib/auth/worker-status";
import { AttendanceCapture } from "@/components/attendance/attendance-capture";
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
  const { data: attendanceHistory } = status.canAttend
    ? await supabase.from("attendance_days")
      .select("id, work_date, status, clock_in_at, clock_out_at, counted_payable_seconds, earned_rupiah, rejection_reason")
      .eq("worker_id", worker.id)
      .order("work_date", { ascending: false }).limit(7)
    : { data: [] };
  const { data: siteContextRows } = status.canAttend
    ? await supabase.rpc("worker_get_site_context")
    : { data: [] };
  const siteContext = siteContextRows?.[0] as { site_name: string; timezone: string } | undefined;
  const siteTimezone = siteContext?.timezone;
  const today = siteTimezone ? dateInTimeZone(new Date(), siteTimezone) : null;
  const { data: categoryHistory } = status.canAttend
    ? await supabase.from("worker_category_history").select("worker_type,effective_from,effective_to")
      .eq("worker_id", worker.id).order("effective_from", { ascending: false })
    : { data: [] };
  const currentWorkerType = today
    ? categoryHistory?.find((entry) => entry.effective_from <= today && (!entry.effective_to || entry.effective_to > today))?.worker_type ?? worker.worker_type
    : worker.worker_type;
  const category = currentWorkerType === "builder" ? "Builder" : currentWorkerType === "laborer" ? "Laborer" : null;
  const todayRecord = attendanceHistory?.find((entry) => entry.work_date === today);

  return (
    <main className="worker-home">
      <header className="worker-home-header">
        <Link className="wordmark" href="/" aria-label="Workforce Attendance home">
          <span className="wordmark-mark" aria-hidden="true">W</span>
          <span>{siteContext?.site_name || "Workforce Attendance"}</span>
        </Link>
        <form action={signOutAndRedirect}>
          <button className="button button-secondary button-small" type="submit">Sign out</button>
        </form>
      </header>

      <section className="worker-status-panel" aria-labelledby="worker-home-title">
        <p className="auth-kicker">Worker account</p>
        <h1 id="worker-home-title">Welcome, {worker.full_name}</h1>
        {pageError === "signout" && (
          <p className="auth-feedback auth-error" role="alert">
            We could not sign you out. Try again or close this browser.
          </p>
        )}
        <div className={`worker-status-badge${status.canAttend ? " is-approved" : ""}`}>
          <span className="status-dot" aria-hidden="true" />
          <span>{status.label}</span>
        </div>
        <p className="worker-status-description">{status.description}</p>
        {category && <p className="worker-category">Worker category <strong>{category}</strong></p>}
        {status.canAttend && (
          <>
            {!siteTimezone ? <p className="auth-feedback" role="status">Attendance setup is not complete yet. Contact the site administrator.</p> : (
              <div className="worker-attendance-notice">Times are recorded by the server in {siteTimezone}. Only approved attendance is included in payroll.</div>
            )}
            {siteTimezone && !todayRecord && <AttendanceCapture eventKind="clock_in" />}
            {siteTimezone && todayRecord?.status === "in_progress" && <AttendanceCapture eventKind="clock_out" />}
            {todayRecord && <div className="attendance-current" aria-live="polite">
              <h2>Today’s attendance · {todayRecord.status.replaceAll("_", " ")}</h2>
              <p>Clock-in {new Date(todayRecord.clock_in_at).toLocaleTimeString("en-GB", { timeZone: siteTimezone || "UTC", hour: "2-digit", minute: "2-digit" })} {timeZoneLabel(new Date(todayRecord.clock_in_at), siteTimezone || "UTC")}
                {todayRecord.clock_out_at ? ` · Clock-out ${new Date(todayRecord.clock_out_at).toLocaleTimeString("en-GB", { timeZone: siteTimezone || "UTC", hour: "2-digit", minute: "2-digit" })} ${timeZoneLabel(new Date(todayRecord.clock_out_at), siteTimezone || "UTC")}` : ""}</p>
              {todayRecord.rejection_reason && <p>Review note: {todayRecord.rejection_reason}</p>}
            </div>}
            <section className="attendance-history" aria-labelledby="history-title">
              <h2 id="history-title">Recent attendance</h2>
              {attendanceHistory?.length ? <ul>{attendanceHistory.map((entry) => <li key={entry.id}>
                <span>{new Date(`${entry.work_date}T12:00:00`).toLocaleDateString("en-GB", { timeZone: siteTimezone || "UTC", dateStyle: "medium" })}</span>
                <span>{entry.status.replaceAll("_", " ")}</span>
                {entry.counted_payable_seconds != null && <span>{(entry.counted_payable_seconds / 3600).toFixed(2)} payable h</span>}
              </li>)}</ul> : <p>No attendance records yet.</p>}
            </section>
          </>
        )}
      </section>
    </main>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <main className="worker-home">
      <header className="worker-home-header">
        <Link className="wordmark" href="/">
          <span className="wordmark-mark" aria-hidden="true">W</span>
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
