import Link from "next/link";
import { redirect } from "next/navigation";
import { signOutAndRedirect } from "@/app/actions/logout";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { describeWorkerStatus, type WorkerLifecycleStatus } from "@/lib/auth/worker-status";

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
    .select("full_name, status, worker_type")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (error || !worker || !workerStatuses.has(worker.status as WorkerLifecycleStatus)) {
    return <Unavailable message="We could not load your registration status. Contact the site administrator if this continues." />;
  }

  const status = describeWorkerStatus(worker.status as WorkerLifecycleStatus);
  const category = worker.worker_type === "builder"
    ? "Builder"
    : worker.worker_type === "laborer"
      ? "Laborer"
      : null;

  return (
    <main className="worker-home">
      <header className="worker-home-header">
        <Link className="wordmark" href="/" aria-label="Workforce Attendance home">
          <span className="wordmark-mark" aria-hidden="true">W</span>
          <span>Workforce Attendance</span>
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
          <div className="worker-attendance-notice">
            Attendance capture will appear here after site and schedule setup is complete.
          </div>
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
