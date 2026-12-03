import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { redirect } from "next/navigation";
import { signOutAndRedirect } from "@/app/actions/logout";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { describeWorkerStatus, type WorkerLifecycleStatus } from "@/lib/auth/worker-status";
import { ServerClock } from "@/components/attendance/server-clock";
import { AdminQuickAccess } from "@/components/admin/admin-quick-access";
import { WorkerAttendanceActions } from "@/components/attendance/worker-attendance-actions";
import { WorkerCorrectionCard, type WorkerCorrection } from "@/components/attendance/worker-correction-form";
import { dateInTimeZone, timeZoneLabel } from "@/lib/dates/site-local";

const workerStatuses = new Set<WorkerLifecycleStatus>([
  "pending",
  "active",
  "rejected",
  "deactivated",
  "deleted",
]);
const correctionsPageSize = 10;
const correctionDateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

type WorkerHomePageProps = {
  searchParams: Promise<{ error?: string; correctionsPage?: string | string[] }>;
};

export default async function WorkerHomePage({ searchParams }: WorkerHomePageProps) {
  const { error: pageError, correctionsPage } = await searchParams;
  const requestedPage = Number(Array.isArray(correctionsPage) ? correctionsPage[0] : correctionsPage);
  let correctionPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100_000) : 1;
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
  const { data: todayRecord } = status.canAttend && today
    ? await supabase.from("attendance_days")
      .select("status, clock_in_at, clock_out_at, work_timezone, rejection_reason, clock_in_approved_at, clock_in_rejected_at, clock_out_approved_at, clock_out_rejected_at")
      .eq("worker_id", worker.id).eq("work_date", today).maybeSingle()
    : { data: null };
  const fetchCorrections = (page: number) => supabase.rpc("worker_list_attendance_corrections", undefined, { count: "exact" })
    .order("work_date", { ascending: true })
    .range((page - 1) * correctionsPageSize, page * correctionsPageSize - 1);
  let correctionResult = status.canAttend ? await fetchCorrections(correctionPage) : null;
  const correctionPageCount = Math.max(1, Math.ceil((correctionResult?.count ?? 0) / correctionsPageSize));
  if (correctionResult && correctionResult.count !== null && correctionPage > correctionPageCount) {
    correctionPage = correctionPageCount;
    correctionResult = await fetchCorrections(correctionPage);
  }
  const { data: corrections, error: correctionsError } = correctionResult ?? {};
  const { data: categoryHistory } = status.canAttend
    ? await supabase.from("worker_category_history").select("worker_type,effective_from,effective_to")
      .eq("worker_id", worker.id).order("effective_from", { ascending: false })
    : { data: [] };
  const currentWorkerType = today
    ? categoryHistory?.find((entry) => entry.effective_from <= today && (!entry.effective_to || entry.effective_to > today))?.worker_type ?? worker.worker_type
    : worker.worker_type;
  const category = currentWorkerType === "builder" ? "Builder" : currentWorkerType === "laborer" ? "Laborer" : null;
  const isActive = status.canAttend;
  const statusLabel = worker.status === "active" ? "Active user" : status.label;
  const statusDescription = worker.status === "active" ? "Your account is active for attendance." : status.description;
  const hasClockReviews = todayRecord?.clock_in_approved_at || todayRecord?.clock_in_rejected_at
    || todayRecord?.clock_out_approved_at || todayRecord?.clock_out_rejected_at;
  const legacyReviewStatus = !hasClockReviews && (todayRecord?.status === "approved" || todayRecord?.status === "rejected")
    ? todayRecord.status
    : "pending_review";
  const clockInRejectedAt = todayRecord?.clock_in_rejected_at;
  const clockOutRejectedAt = todayRecord?.clock_out_rejected_at;
  const rejectionOrder = clockInRejectedAt && clockOutRejectedAt
    ? Date.parse(clockInRejectedAt) - Date.parse(clockOutRejectedAt)
    : 0;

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
            {todayRecord && siteTimezone && <section className="attendance-current" aria-labelledby="today-attendance-title" aria-live="polite">
              <header className="attendance-current-header">
                <h2 id="today-attendance-title">Today’s attendance</h2>
                {["absent", "forgotten", "needs_correction"].includes(todayRecord.status) && (
                  <span className={`worker-status-chip is-${todayRecord.status}`}>{todayRecord.status.replaceAll("_", " ")}</span>
                )}
              </header>
              <div className="attendance-time-list">
                <AttendanceClockRow
                  label="Clock In"
                  time={todayRecord.clock_in_at}
                  timeZone={todayRecord.work_timezone}
                  reviewStatus={todayRecord.clock_in_rejected_at ? "rejected" : todayRecord.clock_in_approved_at ? "approved" : legacyReviewStatus}
                  rejectionReason={rejectionOrder >= 0 ? todayRecord.rejection_reason : null}
                />
                <AttendanceClockRow
                  label="Clock Out"
                  time={todayRecord.clock_out_at}
                  timeZone={todayRecord.work_timezone}
                  reviewStatus={todayRecord.clock_out_rejected_at ? "rejected" : todayRecord.clock_out_approved_at ? "approved" : legacyReviewStatus}
                  rejectionReason={rejectionOrder <= 0 ? todayRecord.rejection_reason : null}
                />
              </div>
              {todayRecord.status === "needs_correction" && <p className="attendance-time-error" role="alert">The recorded times are out of order.</p>}
              {(!todayRecord.clock_in_at || !todayRecord.clock_out_at || clockInRejectedAt || clockOutRejectedAt
                || ["needs_correction", "absent", "rejected"].includes(todayRecord.status)) && (
                <p><a href="#corrections-title">How to correct your attendance</a></p>
              )}
            </section>}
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
      {isActive && (
        <section className="worker-status-panel worker-corrections" aria-labelledby="corrections-title">
          <h2 id="corrections-title">Attendance Corrections</h2>
          {correctionsError ? <p role="alert">Attendance corrections could not be loaded. Refresh to try again.</p>
            : corrections?.length ? <ul className="registration-list worker-directory-list" role="list">{(corrections as WorkerCorrection[]).map((correction) => (
              <WorkerCorrectionCard key={correction.id} correction={correction} now={serverNow.toISOString()}
                dateLabel={correctionDateFormat.format(new Date(`${correction.work_date}T00:00:00Z`))} />
            ))}</ul> : <p>No attendance corrections assigned.</p>}
          {!correctionsError && (
            <nav className="worker-pagination" aria-label="Attendance corrections pagination">
              {correctionPage > 1
                ? <Link className="worker-page-button" href={`/worker?correctionsPage=${correctionPage - 1}#corrections-title`}>Previous</Link>
                : <button className="worker-page-button is-disabled" type="button" disabled>Previous</button>}
              <span className="worker-page-summary">Page {correctionPage} of {correctionPageCount}</span>
              {correctionPage < correctionPageCount
                ? <Link className="worker-page-button" href={`/worker?correctionsPage=${correctionPage + 1}#corrections-title`}>Next</Link>
                : <button className="worker-page-button is-disabled" type="button" disabled>Next</button>}
            </nav>
          )}
        </section>
      )}
    </main>
  );
}

const reviewDisplay = {
  approved: { label: "Approved", color: "#86efac" },
  rejected: { label: "Rejected", color: "#fca5a5" },
  pending_review: { label: "Pending review", color: "#7dd3fc" },
};

function AttendanceClockRow({ label, time, timeZone, reviewStatus, rejectionReason }: {
  label: string;
  time: string | null;
  timeZone: string;
  reviewStatus: keyof typeof reviewDisplay;
  rejectionReason: string | null;
}) {
  const recordedAt = time ? new Date(time) : null;
  const review = reviewDisplay[reviewStatus];

  return (
    <div>
      <h3>{label}</h3>
      <dl className="attendance-clock-details">
        <div>
          <dt>Time:</dt>
          <dd>{recordedAt && time ? (
            <time className="attendance-clock-time" dateTime={time}>
              {recordedAt.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" })}
              {" "}<span>{timeZoneLabel(recordedAt, timeZone)}</span>
            </time>
          ) : "—"}</dd>
        </div>
        <div>
          <dt>Status:</dt>
          <dd>{time
            ? <span style={{ color: review.color }}>{review.label}</span>
            : "Not recorded yet"}</dd>
        </div>
        {time && reviewStatus === "rejected" && (
          <div>
            <dt>Reason:</dt>
            <dd>{rejectionReason || "Reason unavailable"}</dd>
          </div>
        )}
      </dl>
    </div>
  );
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
