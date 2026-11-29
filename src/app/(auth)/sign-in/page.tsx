import Link from "next/link";
import { AdminQuickAccess } from "@/components/admin/admin-quick-access";

export default function SignInChoicePage() {
  return (
    <div className="auth-page">
      <AdminQuickAccess isPublic />

      <main className="auth-layout auth-layout-sign-in">
        <section className="auth-panel" aria-labelledby="sign-in-title">
          <div className="auth-intro">
            <p className="auth-kicker">Sign in</p>
            <h1 id="sign-in-title">Choose your account</h1>
            <p>Select Worker or Admin to continue to the right sign-in form.</p>
          </div>

          <nav className="auth-choices" aria-label="Sign in as">
            <Link className="auth-choice" href="/login">
              <span className="auth-choice-copy">
                <strong>Worker</strong>
                <small>Record attendance and review work hours.</small>
              </span>
              <span className="auth-choice-arrow" aria-hidden="true">→</span>
            </Link>
            <Link className="auth-choice" href="/admin-sign-in">
              <span className="auth-choice-copy">
                <strong>Admin</strong>
                <small>Review registrations and manage the site.</small>
              </span>
              <span className="auth-choice-arrow" aria-hidden="true">→</span>
            </Link>
          </nav>

          <p className="auth-switch">
            Forgot password? <Link href="/forgot-password">Reset it here</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
