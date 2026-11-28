import { describe, expect, it, vi } from "vitest";
import {
  getEmailConfirmationRedirectTo,
  getSupabaseEnvironment,
  getSupabasePublicConfig,
  loginWithSupabase,
  logoutWithSupabase,
  normalizeRegistrationInput,
  registerWithSupabase,
} from "../../../src/lib/supabase/auth";

describe("Supabase public configuration", () => {
  it("reads each public setting through an explicit environment reference", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "legacy_test");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://attendance.example");

    expect(getSupabaseEnvironment()).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy_test",
      NEXT_PUBLIC_SITE_URL: "https://attendance.example",
    });

    vi.unstubAllEnvs();
  });

  it("fails with a clear message when public credentials are missing", () => {
    expect(() => getSupabasePublicConfig({})).toThrow(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  });

  it("prefers the current publishable key and returns only public Supabase credentials", () => {
    expect(
      getSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_public-key",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-key",
        SUPABASE_SERVICE_ROLE_KEY: "never-return-this",
      }),
    ).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_public-key",
    });
  });

  it("accepts the legacy anon key when no publishable key is configured", () => {
    expect(getSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "legacy-public-key",
    })).toEqual({ url: "https://example.supabase.co", publishableKey: "legacy-public-key" });
  });

  it("rejects insecure non-loopback URLs and non-HTTP localhost protocols", () => {
    expect(() => getSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "http://supabase.example",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-key",
    })).toThrow(/valid HTTPS URL/);
    expect(() => getSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "ftp://localhost:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-key",
    })).toThrow(/valid HTTPS URL/);
  });
});

describe("registration input", () => {
  it("normalizes name and email and never forwards a client-selected category", () => {
    const untrustedInput = {
        fullName: "  Ana   Sari  ",
        email: " ANA.SARI@Example.COM ",
        password: "a secure passphrase",
        worker_type: "admin",
      };
    expect(normalizeRegistrationInput(untrustedInput)).toEqual({
      fullName: "Ana Sari",
      email: "ana.sari@example.com",
      password: "a secure passphrase",
    });
  });

  it("rejects incomplete or malformed registration input", () => {
    expect(() =>
      normalizeRegistrationInput({
        fullName: " ",
        email: "not-an-email",
        password: "short",
      }),
    ).toThrow("Enter your name, a valid email, and a password of at least 8 characters.");
  });
});

describe("auth operations", () => {
  it("registers using normalized credentials and a display-name hint only", async () => {
    const signUp = vi.fn().mockResolvedValue({ error: null });
    const result = await registerWithSupabase(
      { auth: { signUp } },
      { fullName: "  Ana   Sari ", email: " ANA@EXAMPLE.COM ", password: "secure-pass" },
      "https://attendance.example/auth/confirm",
    );

    expect(signUp).toHaveBeenCalledWith({
      email: "ana@example.com",
      password: "secure-pass",
      options: {
        data: { full_name: "Ana Sari" },
        emailRedirectTo: "https://attendance.example/auth/confirm",
      },
    });
    expect(result).toEqual({ ok: true, message: "Check your email to confirm your account." });
  });

  it("does not expose provider details from registration errors", async () => {
    const signUp = vi.fn().mockResolvedValue({ error: new Error("secret provider details") });
    const result = await registerWithSupabase(
      { auth: { signUp } },
      { fullName: "Ana Sari", email: "ana@example.com", password: "secure-pass" },
      "https://attendance.example/auth/confirm",
    );

    expect(result).toEqual({ ok: false, message: "We could not create your account. Check your details or try again later." });
    expect(JSON.stringify(result)).not.toContain("secret provider details");
  });

  it("uses a neutral sign-in failure and reports sign-out failure safely", async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ error: new Error("private auth detail") });
    const signOut = vi.fn().mockResolvedValue({ error: new Error("private logout detail") });

    expect(await loginWithSupabase({ auth: { signInWithPassword } }, "ana@example.com", "badpass")).toEqual({
      ok: false,
      message: "Email or password is incorrect.",
    });
    expect(await logoutWithSupabase({ auth: { signOut } })).toEqual({
      ok: false,
      message: "We could not sign you out. Please try again.",
    });
  });
});

describe("email confirmation redirect", () => {
  it("uses the fixed application confirmation endpoint", () => {
    expect(getEmailConfirmationRedirectTo({ NEXT_PUBLIC_SITE_URL: "https://attendance.example" })).toBe(
      "https://attendance.example/auth/confirm",
    );
  });
});
