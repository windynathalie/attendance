import Link from "next/link";
import { requireAdmin } from "@/lib/auth/guards";
import { RegistrationDecisionForms } from "@/components/admin/registration-decision-forms";

export default async function RegistrationsPage() {
  const { client } = await requireAdmin();
  const { data: registrations, error } = await client
    .from("workers")
    .select("id, full_name, normalized_email, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  return (
    <main className="admin-page">
      <header className="admin-header">
        <Link className="wordmark" href="/admin/registrations" aria-label="Workforce Attendance admin home">
          <span className="wordmark-mark" aria-hidden="true">W</span>
          <span>WORKFORCE <span className="wordmark-light">ATTENDANCE</span></span>
        </Link>
        <nav aria-label="Administrator"><Link className="nav-link" href="/admin/workers">Worker directory</Link><Link className="nav-link" href="/admin/attendance">Attendance review</Link><Link className="nav-link" href="/admin/payroll">Payroll</Link><Link className="nav-link" href="/admin/settings">Settings</Link><Link className="nav-link" href="/worker">Worker view</Link></nav>
      </header>

      <section className="admin-content" aria-labelledby="registrations-title">
        <p className="auth-kicker">Administrator</p>
        <div className="admin-title-row">
          <div>
            <h1 id="registrations-title">Worker registrations</h1>
            <p className="admin-intro">Review each new account and assign a category when approving it.</p>
          </div>
          <span className="admin-count" aria-label={`${registrations?.length ?? 0} pending registrations`}>
            {registrations?.length ?? 0} pending
          </span>
        </div>

        {error ? (
          <p className="auth-feedback auth-error" role="alert">We could not load registrations. Refresh the page to try again.</p>
        ) : registrations?.length ? (
          <ul className="registration-list">
            {registrations.map((registration) => (
              <li className="registration-card" key={registration.id}>
                <div className="registration-identity">
                  <h2>{registration.full_name}</h2>
                  <a href={`mailto:${registration.normalized_email}`}>{registration.normalized_email}</a>
                  <p>Registered {new Date(registration.created_at).toLocaleString("en-GB", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Jakarta",
                  })} WIB</p>
                </div>
                <RegistrationDecisionForms workerId={registration.id} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="admin-empty-state">
            <span className="admin-empty-mark" aria-hidden="true">✓</span>
            <h2>All caught up</h2>
            <p>New worker registrations will appear here after email confirmation.</p>
          </div>
        )}
      </section>
    </main>
  );
}
