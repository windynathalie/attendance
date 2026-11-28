"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState, useTransition } from "react";

export type AuthFormResult = {
  success?: boolean;
  message?: string;
  error?: string;
  redirectTo?: string;
  confirmationRequired?: boolean;
};

type AuthFormProps = {
  mode: "register" | "login" | "admin-login" | "reset-request" | "reset-password";
  action: (formData: FormData) => Promise<AuthFormResult>;
  invalidLink?: boolean;
  initialNotice?: string;
  initialError?: string;
};

export default function AuthForm({ mode, action, invalidLink = false, initialNotice = "", initialError = "" }: AuthFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(initialError);
  const [success, setSuccess] = useState(initialNotice);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const isRegister = mode === "register";
  const isAdminLogin = mode === "admin-login";
  const isLogin = mode === "login" || isAdminLogin;
  const isResetRequest = mode === "reset-request";
  const isResetPassword = mode === "reset-password";
  const title = isRegister
    ? "Create your account"
    : isLogin
      ? isAdminLogin ? "Administrator sign in" : "Worker sign in"
      : isResetRequest
        ? "Reset your password"
        : "Choose a new password";

  function showError(message: string) {
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const formData = new FormData(event.currentTarget);

    if (
      isResetPassword &&
      formData.get("password") !== formData.get("confirmPassword")
    ) {
      showError("Passwords do not match. Enter the same password in both fields.");
      return;
    }

    startTransition(async () => {
      try {
        const result = await action(formData);
        if (result.redirectTo) {
          router.push(result.redirectTo);
          return;
        }
        if (result.success) {
          if (isRegister && result.confirmationRequired) {
            setSuccess(
              "Check your email for a confirmation link before signing in.",
            );
          } else {
            setSuccess(result.message ?? "You are signed in.");
          }
          return;
        }
        showError(result.error ?? "We could not complete that request. Try again.");
      } catch {
        showError("We could not connect. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="auth-page">
      <header className="auth-header">
        <Link className="wordmark" href="/" aria-label="Workforce Attendance home">
          <span className="wordmark-mark" aria-hidden="true">W</span>
          <span>Workforce Attendance</span>
        </Link>
        <Link className="nav-link" href={isRegister || isAdminLogin ? "/login" : "/register"}>
          {isRegister ? "Already registered? Sign in" : isAdminLogin ? "Worker sign in" : "New worker? Register"}
        </Link>
      </header>

      <main className="auth-layout">
        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-intro">
            <p className="auth-kicker">{isAdminLogin ? "Administrator access" : "Worker account"}</p>
            <h1 id="auth-title">{title}</h1>
            <p>
              {isRegister
                ? "Use your own name and email. An administrator assigns your work category after review."
                : isAdminLogin
                  ? "Use the account the site owner gave administrator access. We’ll take you straight to worker registrations."
                  : isLogin
                  ? "Use the email address and password you registered with."
                  : isResetRequest
                    ? "Enter your account email. We’ll show the same confirmation whether or not it matches an account."
                    : "Set a new password for your account. Use 8 to 128 characters."}
            </p>
          </div>

          {invalidLink && isResetPassword && (
            <p className="auth-feedback auth-error" role="alert">
              This password reset link is invalid or expired. Request a new link to continue.
            </p>
          )}

          {error && (
            <p className="auth-feedback auth-error" role="alert" tabIndex={-1} ref={errorRef}>
              {error}
            </p>
          )}
          {success && (
            <p className="auth-feedback auth-success" role="status" aria-live="polite">
              {success}
            </p>
          )}

          {!invalidLink && !(isResetPassword && success) && <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <div className="form-field">
                <label htmlFor="full-name">Full name</label>
                <input
                  autoComplete="name"
                  id="full-name"
                  name="fullName"
                  type="text"
                  maxLength={120}
                  required
                />
              </div>
            )}
            {!isResetPassword && <div className="form-field">
              <label htmlFor="email">Email address</label>
              <input autoComplete="email" id="email" name="email" type="email" required />
            </div>}
            {!isResetRequest && <div className="form-field">
              <label htmlFor="password">{isResetPassword ? "New password" : "Password"}</label>
              <input
                autoComplete={isResetPassword || isRegister ? "new-password" : "current-password"}
                id="password"
                name="password"
                type="password"
                minLength={isRegister || isResetPassword ? 8 : undefined}
                maxLength={isRegister || isResetPassword ? 128 : undefined}
                required
              />
              {(isRegister || isResetPassword) && <p className="field-hint">{isResetPassword ? "Use 8 to 128 characters." : "Use at least 8 characters."}</p>}
            </div>}
            {isResetPassword && <div className="form-field">
              <label htmlFor="confirm-password">Confirm password</label>
              <input
                autoComplete="new-password"
                id="confirm-password"
                name="confirmPassword"
                type="password"
                minLength={8}
                maxLength={128}
                required
              />
            </div>}
            <button className="button button-primary auth-submit" type="submit" disabled={pending}>
              {pending
                ? isRegister ? "Creating account…" : isLogin ? "Signing in…" : isResetRequest ? "Sending link…" : "Updating password…"
                : isRegister ? "Create account" : isAdminLogin ? "Sign in to admin panel" : isLogin ? "Sign in" : isResetRequest ? "Send reset link" : "Update password"}
            </button>
          </form>}

          {isLogin && <p className="auth-recovery-link"><Link href="/forgot-password">Forgot password?</Link></p>}
          {isRegister && <p className="auth-switch">
            Already have an account? <Link href="/login">Sign in</Link>
          </p>}
          {isLogin && !isAdminLogin && <p className="auth-switch">
            Need an account? <Link href="/register">Register as a worker</Link>
          </p>}
          {isLogin && !isAdminLogin && <p className="auth-switch">
            Site administrator? <Link href="/admin-sign-in">Sign in to admin</Link>
          </p>}
          {isAdminLogin && <p className="auth-switch">
            Worker account? <Link href="/login">Use worker sign-in</Link>
          </p>}
          {(isResetRequest || isResetPassword) && <p className="auth-switch">
            <Link href={isResetPassword && invalidLink ? "/forgot-password" : "/login"}>
              {isResetPassword && invalidLink ? "Request a new reset link" : "Back to sign in"}
            </Link>
          </p>}
        </section>

        <aside className="auth-aside" aria-label={isAdminLogin ? "About administrator access" : "What happens next"}>
          {isAdminLogin ? <>
            <p className="auth-aside-label">Administrator portal</p>
            <h2>Manage your workforce.</h2>
            <ol className="auth-steps">
              <li><span className="step-mark" aria-hidden="true">1</span><div><strong>Review registrations</strong><p>Approve new workers and assign their category.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">2</span><div><strong>Review attendance</strong><p>Check daily records and supporting evidence.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">3</span><div><strong>Manage the site</strong><p>Set work schedules, wages, and site details.</p></div></li>
            </ol>
            <p className="auth-aside-note">Worker accounts need administrator access before they can open this area.</p>
          </> : <>
          <p className="auth-aside-label">Before your first workday</p>
          <h2>One clear step at a time.</h2>
          <ol className="auth-steps">
            <li><span className="step-mark" aria-hidden="true">1</span><div><strong>Confirm your email</strong><p>We use it to protect access to your account.</p></div></li>
            <li><span className="step-mark" aria-hidden="true">2</span><div><strong>Wait for admin review</strong><p>Your category is assigned when your registration is approved.</p></div></li>
            <li><span className="step-mark" aria-hidden="true">3</span><div><strong>Record attendance</strong><p>Once approved, use your device camera and location at the site.</p></div></li>
          </ol>
          <p className="auth-aside-note">Submitted attendance is reviewed before it counts toward payroll.</p>
          </>}
        </aside>
      </main>

      <footer className="auth-footer">
        <span>Workforce Attendance</span>
        <Link href="/">Back to home</Link>
      </footer>
    </div>
  );
}
