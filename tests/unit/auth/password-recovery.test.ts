import { describe, expect, it, vi } from "vitest";
import {
  getAuthCallbackDestination,
  getEmailConfirmationRedirectTo,
  getEmailConfirmationDestination,
  getPasswordRecoveryRedirectTo,
  getSupabaseSiteOrigin,
  requestPasswordResetWithSupabase,
  updatePasswordWithSupabase,
} from "../../../src/lib/supabase/auth";

describe("password recovery redirect configuration", () => {
  it("uses a validated canonical site origin for the fixed callback URL", () => {
    const env = { NEXT_PUBLIC_SITE_URL: "https://attendance.example/" };
    expect(getSupabaseSiteOrigin(env)).toBe("https://attendance.example");
    expect(getPasswordRecoveryRedirectTo(env)).toBe(
      "https://attendance.example/auth/reset-callback",
    );
    expect(getEmailConfirmationRedirectTo(env)).toBe(
      "https://attendance.example/auth/confirm",
    );
  });

  it("rejects a site URL with a path, query, or unsafe protocol", () => {
    expect(() => getSupabaseSiteOrigin({ NEXT_PUBLIC_SITE_URL: "https://site.example/worker" })).toThrow();
    expect(() => getSupabaseSiteOrigin({ NEXT_PUBLIC_SITE_URL: "https://site.example/?next=https://evil.example" })).toThrow();
    expect(() => getSupabaseSiteOrigin({ NEXT_PUBLIC_SITE_URL: "http://site.example" })).toThrow();
  });

  it("uses a fixed internal reset destination regardless of untrusted query values", () => {
    expect(getAuthCallbackDestination("https://attendance.example", false)).toBe(
      "https://attendance.example/reset-password?error=invalid_link",
    );
    expect(getAuthCallbackDestination("https://attendance.example", true)).toBe(
      "https://attendance.example/reset-password",
    );
  });

  it("uses a fixed login destination after email confirmation", () => {
    expect(getEmailConfirmationDestination("https://attendance.example", true)).toBe(
      "https://attendance.example/login?confirmed=1",
    );
    expect(getEmailConfirmationDestination("https://attendance.example", false)).toBe(
      "https://attendance.example/login?confirmed=0",
    );
  });
});

describe("password reset request", () => {
  it("returns the same neutral message for provider success and failure", async () => {
    const resetPasswordForEmail = vi.fn().mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({
      error: new Error("provider details must not be exposed"),
    });
    const client = { auth: { resetPasswordForEmail } };
    const options = { redirectTo: "https://attendance.example/auth/reset-callback" };

    const first = await requestPasswordResetWithSupabase(client, "Person@Example.com", options.redirectTo);
    const second = await requestPasswordResetWithSupabase(client, "person@example.com", options.redirectTo);

    expect(first).toEqual({
      ok: true,
      message: "If an account matches that email, we’ll send a password reset link.",
    });
    expect(second).toEqual(first);
    expect(resetPasswordForEmail).toHaveBeenCalledWith("person@example.com", options);
  });

  it("returns the same neutral message for malformed addresses without calling Auth", async () => {
    const resetPasswordForEmail = vi.fn();
    const result = await requestPasswordResetWithSupabase(
      { auth: { resetPasswordForEmail } },
      "not-an-email",
      "https://attendance.example/auth/reset-callback",
    );
    expect(result).toEqual({
      ok: true,
      message: "If an account matches that email, we’ll send a password reset link.",
    });
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("password update", () => {
  it("requires an authenticated recovery session before changing the password", async () => {
    const getUser = vi.fn().mockResolvedValue({ data: { user: null }, error: null });
    const updateUser = vi.fn();
    const result = await updatePasswordWithSupabase(
      { auth: { getUser, updateUser } },
      "a-new-secure-password",
    );
    expect(result).toEqual({ ok: false, message: "Your reset session has expired. Request a new link." });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("updates an authenticated user's password without exposing provider errors", async () => {
    const getUser = vi.fn().mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    const updateUser = vi.fn().mockResolvedValue({ error: new Error("private auth detail") });
    const result = await updatePasswordWithSupabase(
      { auth: { getUser, updateUser } },
      "a-new-secure-password",
    );
    expect(updateUser).toHaveBeenCalledWith({ password: "a-new-secure-password" });
    expect(result).toEqual({ ok: false, message: "We could not update your password. Try again." });
    expect(JSON.stringify(result)).not.toContain("private auth detail");
  });

  it("rejects weak passwords before checking or mutating the session", async () => {
    const getUser = vi.fn();
    const updateUser = vi.fn();
    const result = await updatePasswordWithSupabase(
      { auth: { getUser, updateUser } },
      "short",
    );
    expect(result).toEqual({ ok: false, message: "Use a password between 8 and 128 characters." });
    expect(getUser).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });
});
