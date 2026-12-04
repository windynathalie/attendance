"use client";

import Link from "next/link";
import { AdminQuickAccess } from "@/components/admin/admin-quick-access";
import { FieldError } from "@/components/ui/field-error";
import { getBackendRequestErrorMessage } from "@/lib/network/backend-request-error";
import { useRouter } from "next/navigation";
import { type ComponentPropsWithoutRef, FormEvent, useEffect, useRef, useState, useTransition } from "react";

export type AuthFormResult = {
  success?: boolean;
  message?: string;
  error?: string;
  redirectTo?: string;
};

type AuthFormProps = {
  mode: "register" | "login" | "admin-login" | "reset-request" | "reset-password";
  action: (formData: FormData) => Promise<AuthFormResult>;
  invalidLink?: boolean;
  initialNotice?: string;
  initialError?: string;
};

type AuthField = "fullName" | "email" | "password";

type PasswordInputProps = Omit<ComponentPropsWithoutRef<"input">, "type"> & {
  id: string;
  label: string;
};

function PasswordInput({ id, label, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input {...props} id={id} type={visible ? "text" : "password"} required />
        <button
          className="password-toggle"
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-controls={id}
          onClick={() => setVisible((current) => !current)}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {visible ? (
              <>
                <path d="M10.7 5.1A11 11 0 0 1 12 5c6 0 10 7 10 7a19 19 0 0 1-3.1 3.8M6.2 6.2C3.6 8.1 2 12 2 12s4 7 10 7a10 10 0 0 0 5.8-1.8" />
                <path d="M10 10a3 3 0 0 0 4 4M3 3l18 18" />
              </>
            ) : (
              <>
                <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
        </button>
      </div>
    </>
  );
}

export default function AuthForm({ mode, action, invalidLink = false, initialNotice = "", initialError = "" }: AuthFormProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(initialError);
  const [success, setSuccess] = useState(initialNotice);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthField, string>>>({});
  const errorRef = useRef<HTMLParagraphElement>(null);
  const registrationRedirectRef = useRef<number | null>(null);
  const isRegister = mode === "register";
  const isAdminLogin = mode === "admin-login";
  const isLogin = mode === "login" || isAdminLogin;
  const isResetRequest = mode === "reset-request";
  const isResetPassword = mode === "reset-password";
  const isPasswordRecovery = isResetRequest || isResetPassword;

  useEffect(() => () => {
    if (registrationRedirectRef.current !== null) {
      window.clearTimeout(registrationRedirectRef.current);
    }
  }, []);
  const title = isRegister
    ? "Create a worker account"
    : isLogin
      ? isAdminLogin ? "Administrator sign in" : "Sign in to your account"
      : isResetRequest
        ? "Reset your password"
        : "Choose a new password";

  function showError(message: string) {
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isRegister && success) return;
    const form = event.currentTarget;
    setError("");
    setSuccess("");
    const formData = new FormData(form);

    if (isRegister || isLogin || isResetRequest) {
      const registrationErrors: Partial<Record<AuthField, string>> = {};
      const fullName = String(formData.get("fullName") ?? "").trim();
      const email = String(formData.get("email") ?? "").trim();
      const password = String(formData.get("password") ?? "");

      if (isRegister && !fullName) registrationErrors.fullName = "Enter your full name.";
      if (!email) registrationErrors.email = "Enter your email address.";
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) registrationErrors.email = "Enter a valid email address.";
      if (isRegister || isLogin) {
        if (!password) registrationErrors.password = isRegister ? "Enter a password." : "Enter your password.";
        else if (isRegister && password.length < 8) registrationErrors.password = "Password is too short.";
      }

      setFieldErrors(registrationErrors);
      if (Object.keys(registrationErrors).length > 0) {
        requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
        return;
      }
    }
    setFieldErrors({});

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
          setSuccess(result.message ?? "You are signed in.");
          if (isRegister) {
            registrationRedirectRef.current = window.setTimeout(() => {
              router.push("/login");
            }, 3000);
          }
          return;
        }
        showError(result.error ?? "We could not complete that request. Try again.");
      } catch (caught) {
        showError(getBackendRequestErrorMessage(caught) ?? "We could not connect. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="auth-page">
      <AdminQuickAccess
        isPublic
        includeSignIn={isRegister || isResetRequest}
        includeRegister={!isRegister && !isResetPassword}
        includeBack={!isResetPassword}
      />

      <main className={`auth-layout${isResetRequest ? " auth-layout-sign-in" : isRegister ? " auth-layout-register" : ""}`}>
        <section className="auth-panel" aria-labelledby="auth-title">
          <div className={`auth-intro${isResetRequest ? " auth-intro-recovery" : ""}`}>
            <div className="auth-kicker-row">
              <p className="auth-kicker">{isAdminLogin ? "Administrator access" : isRegister ? "Worker registration" : isLogin ? "Worker account" : "Account help"}</p>
            </div>
            <h1 id="auth-title">{title}</h1>
            {!isResetRequest && !isRegister && <p>
              {isAdminLogin
                ? "Use the account the site owner gave administrator access. We’ll take you straight to worker registrations."
                : isLogin
                  ? "Use the email address and password you used to register."
                  : "Set a new password for your account. Use 8 to 128 characters."}
            </p>}
          </div>

          {(isResetRequest || isRegister) && <section className="auth-recovery-guide" aria-labelledby="auth-recovery-guide-title">
            <h2 id="auth-recovery-guide-title">What happens next</h2>
            {isResetRequest ? <ol className="auth-steps auth-steps-inline" aria-label="Password reset steps">
              <li><span className="step-mark" aria-hidden="true">1</span><div><strong>Send the request</strong><p>Enter your account email and select Send reset link.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">2</span><div><strong>Check your email</strong><p>If it matches an account, look for the link in your inbox or spam folder.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">3</span><div><strong>Set a new password</strong><p>Open the reset link and follow the instructions.</p></div></li>
            </ol> : <ol className="auth-steps auth-steps-inline" aria-label="Worker registration steps">
              <li><span className="step-mark" aria-hidden="true">1</span><div><strong>Account created</strong><p>Sign in with the email and password you used to register.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">2</span><div><strong>Wait for admin review</strong><p>An administrator reviews your registration and assigns your worker category.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">3</span><div><strong>Record attendance</strong><p>Once approved, use your device camera and location at the site.</p></div></li>
            </ol>}
          </section>}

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

          {!invalidLink && !(isResetPassword && success) && <form className="auth-form" noValidate={isRegister || isLogin || isResetRequest} onSubmit={handleSubmit}>
            {isRegister && (
              <div className="form-field">
                <label htmlFor="full-name">Full name</label>
                <input
                  autoComplete="name"
                  id="full-name"
                  name="fullName"
                  type="text"
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  aria-describedby={fieldErrors.fullName ? "full-name-error" : undefined}
                  onChange={() => setFieldErrors((current) => ({ ...current, fullName: undefined }))}
                  maxLength={120}
                  required
                />
                {fieldErrors.fullName && <FieldError id="full-name-error" message={fieldErrors.fullName} />}
              </div>
            )}
            {!isResetPassword && <div className="form-field">
              <label htmlFor="email">Email address</label>
              <input
                autoComplete="email"
                id="email"
                name="email"
                type="email"
                aria-invalid={Boolean((isRegister || isLogin || isResetRequest) && fieldErrors.email)}
                aria-describedby={(isRegister || isLogin || isResetRequest) && fieldErrors.email ? "email-error" : undefined}
                onChange={isRegister || isLogin || isResetRequest ? () => setFieldErrors((current) => ({ ...current, email: undefined })) : undefined}
                required
              />
              {(isRegister || isLogin || isResetRequest) && fieldErrors.email && <FieldError id="email-error" message={fieldErrors.email} />}
            </div>}
            {!isResetRequest && <div className="form-field">
              <PasswordInput
                label={isResetPassword ? "New password" : "Password"}
                autoComplete={isResetPassword || isRegister ? "new-password" : "current-password"}
                id="password"
                name="password"
                aria-invalid={Boolean((isRegister || isLogin) && fieldErrors.password)}
                aria-describedby={isRegister ? [!fieldErrors.password ? "password-hint" : "", fieldErrors.password ? "password-error" : ""].filter(Boolean).join(" ") : (isLogin || isResetPassword) && fieldErrors.password ? "password-error" : isResetPassword ? "password-hint" : undefined}
                onChange={isRegister || isLogin ? () => setFieldErrors((current) => ({ ...current, password: undefined })) : undefined}
                minLength={isRegister || isResetPassword ? 8 : undefined}
                maxLength={isRegister || isResetPassword ? 128 : undefined}
                required
              />
              {(isRegister || isResetPassword) && !(isRegister && fieldErrors.password) && <p className="field-hint" id="password-hint">{isResetPassword ? "Use 8 to 128 characters." : "Use at least 8 characters."}</p>}
              {(isRegister || isLogin) && fieldErrors.password && <FieldError id="password-error" message={fieldErrors.password} />}
            </div>}
            {isResetPassword && <div className="form-field">
              <PasswordInput
                label="Confirm password"
                autoComplete="new-password"
                id="confirm-password"
                name="confirmPassword"
                minLength={8}
                maxLength={128}
                required
              />
            </div>}
            <button className="button button-primary auth-submit" type="submit" disabled={pending || (isRegister && Boolean(success))} aria-busy={pending}>
              {pending && <svg className="auth-submit-spinner" aria-hidden="true" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity=".28" strokeWidth="3" /><path d="M17.5 10A7.5 7.5 0 0 0 10 2.5" stroke="currentColor" strokeLinecap="round" strokeWidth="3" /></svg>}
              <span aria-live="polite">{pending
                ? isRegister ? "Creating account…" : isLogin ? "Signing in…" : isResetRequest ? "Sending link…" : "Updating password…"
                : isRegister ? "Create account" : isAdminLogin ? "Sign in to admin panel" : isLogin ? "Sign in" : isResetRequest ? "Send reset link" : "Update password"}</span>
            </button>
          </form>}

          {isResetPassword && invalidLink && <p className="auth-switch">
            <Link href="/forgot-password">Request a new reset link</Link>
          </p>}
        </section>

        {!isResetRequest && !isRegister && <aside className="auth-aside" aria-label={isAdminLogin ? "About administrator access" : isPasswordRecovery ? "Password recovery steps" : "What happens next"}>
          {isPasswordRecovery ? <>
            <p className="auth-aside-label">Account recovery</p>
            <h2>Get back into your account.</h2>
            <ol className="auth-steps">
              <li><span className="step-mark" aria-hidden="true">1</span><div><strong>Request a reset link</strong><p>Enter the email address connected to your account.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">2</span><div><strong>Check your email</strong><p>Open the secure link we send you.</p></div></li>
              <li><span className="step-mark" aria-hidden="true">3</span><div><strong>Choose a new password</strong><p>Return here and sign in with your new password.</p></div></li>
            </ol>
            <p className="auth-aside-note">For security, the confirmation message does not reveal whether an email matches an account.</p>
          </> : isAdminLogin ? <>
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
            <li><span className="step-mark" aria-hidden="true">1</span><div><strong>Create your account</strong><p>Register with your name, email, and password.</p></div></li>
            <li><span className="step-mark" aria-hidden="true">2</span><div><strong>Wait for admin review</strong><p>Your category is assigned when your registration is approved.</p></div></li>
            <li><span className="step-mark" aria-hidden="true">3</span><div><strong>Record attendance</strong><p>Once approved, use your device camera and location at the site.</p></div></li>
          </ol>
          <p className="auth-aside-note">Submitted attendance is reviewed before it counts toward payroll.</p>
          </>}
        </aside>}
      </main>
    </div>
  );
}
