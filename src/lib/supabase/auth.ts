import { getBackendRequestErrorMessage } from "@/lib/network/backend-request-error";

type SignupProvider = {
  auth: {
    signUp: (input: {
      email: string;
      password: string;
      options: { data: { full_name: string } };
    }) => Promise<{ error: unknown | null }>;
  };
};

type LoginProvider = {
  auth: {
    signInWithPassword: (input: {
      email: string;
      password: string;
    }) => Promise<{ error: unknown | null }>;
  };
};

type LogoutProvider = {
  auth: { signOut: () => Promise<{ error: unknown | null }> };
};

type PasswordResetProvider = {
  auth: {
    resetPasswordForEmail: (
      email: string,
      options: { redirectTo: string },
    ) => Promise<{ error: unknown | null }>;
  };
};

type PasswordUpdateProvider = {
  auth: {
    getUser: () => Promise<{ data: { user: unknown | null }; error: unknown | null }>;
    updateUser: (attributes: { password: string }) => Promise<{ error: unknown | null }>;
  };
};

const passwordResetMessage = "If an account matches that email, we’ll send a password reset link.";
const accountAlreadyExistsMessage = "An account with this email already exists. Sign in or use a different email address.";

function getRegistrationErrorMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "user_already_exists"
  ) {
    return accountAlreadyExistsMessage;
  }

  return getBackendRequestErrorMessage(error) ??
    "We could not create your account. Check your details or try again later.";
}

export type RegistrationInput = {
  fullName: unknown;
  email: unknown;
  password: unknown;
};

export type NormalizedRegistrationInput = {
  fullName: string;
  email: string;
  password: string;
};

export type SafeAuthResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

/**
 * Read each public setting through a static property reference so Next.js can
 * inline the NEXT_PUBLIC_* values into server bundles during the production build.
 */
export function getSupabaseEnvironment(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  };
}

export function getSupabasePublicConfig(
  env: Record<string, string | undefined>,
): { url: string; publishableKey: string } {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !publishableKey) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in your environment before using authentication.",
    );
  }

  try {
    const parsed = new URL(url);
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if (
      (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) ||
      parsed.username ||
      parsed.password
    ) {
      throw new Error("invalid protocol");
    }
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid HTTPS URL (or localhost for development).");
  }

  return { url, publishableKey };
}

export function getSupabaseSiteOrigin(
  env: Record<string, string | undefined>,
): string {
  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!siteUrl) {
    throw new Error("Set NEXT_PUBLIC_SITE_URL to the canonical HTTPS origin of this app.");
  }

  try {
    const parsed = new URL(siteUrl);
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    const isSecure = parsed.protocol === "https:";
    if (
      (!isSecure && !(parsed.protocol === "http:" && isLoopback)) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== "/" ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error("invalid site origin");
    }
    return parsed.origin;
  } catch {
    throw new Error(
      "NEXT_PUBLIC_SITE_URL must be an HTTPS origin (or loopback HTTP for local development), without a path, query, or fragment.",
    );
  }
}

export function getPasswordRecoveryRedirectTo(
  env: Record<string, string | undefined>,
): string {
  return `${getSupabaseSiteOrigin(env)}/auth/reset-callback`;
}

export function getAuthCallbackDestination(
  siteOrigin: string,
  hasValidSession: boolean,
): string {
  const destination = new URL("/reset-password", siteOrigin);
  if (!hasValidSession) destination.searchParams.set("error", "invalid_link");
  return destination.toString();
}

export function getEmailConfirmationDestination(
  siteOrigin: string,
  hasValidSession: boolean,
): string {
  const destination = new URL("/login", siteOrigin);
  destination.searchParams.set("confirmed", hasValidSession ? "1" : "0");
  return destination.toString();
}

export function normalizeRegistrationInput(
  input: RegistrationInput,
): NormalizedRegistrationInput {
  const fullName = typeof input.fullName === "string"
    ? input.fullName.trim().replace(/\s+/g, " ")
    : "";
  const email = typeof input.email === "string"
    ? input.email.trim().toLowerCase()
    : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (
    !fullName ||
    fullName.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    password.length < 8 ||
    password.length > 128
  ) {
    throw new Error("Enter your name, a valid email, and a password of at least 8 characters.");
  }

  return { fullName, email, password };
}

export async function registerWithSupabase(
  client: SignupProvider,
  input: RegistrationInput,
): Promise<SafeAuthResult> {
  let registration: NormalizedRegistrationInput;
  try {
    registration = normalizeRegistrationInput(input);
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Check the registration details and try again.",
    };
  }

  try {
    const { error } = await client.auth.signUp({
      email: registration.email,
      password: registration.password,
      options: {
        data: { full_name: registration.fullName },
      },
    });

    if (error) {
      return { ok: false, message: getRegistrationErrorMessage(error) };
    }

    return {
      ok: true,
      message: "Account created successfully. An administrator will review your registration.",
    };
  } catch (error) {
    return { ok: false, message: getRegistrationErrorMessage(error) };
  }
}

export async function loginWithSupabase(
  client: LoginProvider,
  emailInput: unknown,
  passwordInput: unknown,
): Promise<SafeAuthResult> {
  const email = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
  const password = typeof passwordInput === "string" ? passwordInput : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    return { ok: false, message: "Email or password is incorrect." };
  }

  try {
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      const backendRequestError = getBackendRequestErrorMessage(error);
      if (backendRequestError) return { ok: false, message: backendRequestError };
      const isTransientFetchFailure = typeof error === "object"
        && error !== null
        && "name" in error
        && error.name === "AuthRetryableFetchError";

      return {
        ok: false,
        message: isTransientFetchFailure
          ? "Sign-in is temporarily unavailable. Check your connection and try again."
          : "Email or password is incorrect.",
      };
    }
    return { ok: true, message: "Signed in successfully." };
  } catch (error) {
    return { ok: false, message: getBackendRequestErrorMessage(error) ?? "Sign-in is temporarily unavailable. Check your connection and try again." };
  }
}

export async function logoutWithSupabase(
  client: LogoutProvider,
): Promise<SafeAuthResult> {
  try {
    const { error } = await client.auth.signOut();
    if (error) return { ok: false, message: "We could not sign you out. Please try again." };
    return { ok: true, message: "Signed out successfully." };
  } catch {
    return { ok: false, message: "We could not sign you out. Please try again." };
  }
}

export async function requestPasswordResetWithSupabase(
  client: PasswordResetProvider,
  emailInput: unknown,
  redirectTo: string,
): Promise<SafeAuthResult> {
  const email = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: true, message: passwordResetMessage };
  }

  try {
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
    const networkError = getBackendRequestErrorMessage(error);
    if (networkError) return { ok: false, message: networkError };
  } catch (error) {
    const networkError = getBackendRequestErrorMessage(error);
    if (networkError) return { ok: false, message: networkError };
    // Keep the response identical for existing, missing, and provider-rejected accounts.
  }
  return { ok: true, message: passwordResetMessage };
}

export async function updatePasswordWithSupabase(
  client: PasswordUpdateProvider,
  passwordInput: unknown,
): Promise<SafeAuthResult> {
  const password = typeof passwordInput === "string" ? passwordInput : "";
  if (password.length < 8 || password.length > 128) {
    return { ok: false, message: "Use a password between 8 and 128 characters." };
  }

  try {
    const { data, error: sessionError } = await client.auth.getUser();
    if (sessionError || !data.user) {
      return { ok: false, message: "Your reset session has expired. Request a new link." };
    }

    const { error } = await client.auth.updateUser({ password });
    if (error) return { ok: false, message: "We could not update your password. Try again." };
    return { ok: true, message: "Your password has been updated. You can now sign in." };
  } catch (error) {
    return { ok: false, message: getBackendRequestErrorMessage(error) ?? "We could not update your password. Try again." };
  }
}
