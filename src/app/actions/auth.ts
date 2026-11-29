"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  loginWithSupabase,
  logoutWithSupabase,
  getPasswordRecoveryRedirectTo,
  getSupabaseEnvironment,
  requestPasswordResetWithSupabase,
  registerWithSupabase,
  updatePasswordWithSupabase,
} from "@/lib/supabase/auth";

export type AuthActionResult =
  | { success: true; message: string; redirectTo?: string }
  | { success: false; error: string };

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function registerWorker(formData: FormData): Promise<AuthActionResult> {
  if (process.env.WORKER_PROFILE_TRIGGER_READY !== "true") {
    return {
      success: false,
      error: "Worker registration is not enabled until the database profile setup is applied.",
    };
  }

  try {
    const client = await createSupabaseServerClient();
    const result = await registerWithSupabase(client, {
      fullName: formString(formData, "fullName"),
      email: formString(formData, "email"),
      password: formString(formData, "password"),
    });

    return result.ok
      ? { success: true, message: result.message }
      : { success: false, error: result.message };
  } catch {
    return {
      success: false,
      error: "Account registration is temporarily unavailable. Please try again later.",
    };
  }
}

export async function signInWorker(formData: FormData): Promise<AuthActionResult> {
  try {
    const client = await createSupabaseServerClient();
    const result = await loginWithSupabase(
      client,
      formString(formData, "email"),
      formString(formData, "password"),
    );

    if (!result.ok) return { success: false, error: result.message };

    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError || !user) {
      await client.auth.signOut();
      return {
        success: false,
        error: "We could not verify your worker account. Please try again.",
      };
    }

    const { data: worker, error: workerError } = await client
      .from("workers")
      .select("status")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (workerError) {
      await client.auth.signOut();
      return {
        success: false,
        error: "We could not check your registration status. Please try again.",
      };
    }

    if (!worker || !["active", "pending"].includes(worker.status)) {
      await client.auth.signOut();
      const error = worker?.status === "rejected"
        ? "Your registration was not approved. Please contact the site administrator for help."
        : worker?.status === "deactivated"
          ? "Your worker account is inactive. Please contact the site administrator to reactivate it."
          : "This worker account is no longer available. Please contact the site administrator for help.";
      return { success: false, error };
    }

    return { success: true, message: result.message, redirectTo: "/worker" };
  } catch {
    return {
      success: false,
      error: "Sign-in is temporarily unavailable. Please try again later.",
    };
  }
}

export async function signInAdmin(formData: FormData): Promise<AuthActionResult> {
  try {
    const client = await createSupabaseServerClient();
    const result = await loginWithSupabase(
      client,
      formString(formData, "email"),
      formString(formData, "password"),
    );

    if (!result.ok) return { success: false, error: result.message };

    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError || !user?.email_confirmed_at) {
      await client.auth.signOut();
      return {
        success: false,
        error: "Confirm your email before signing in to the administrator area.",
      };
    }

    const { data: membership, error: membershipError } = await client
      .from("admin_memberships")
      .select("user_id")
      .eq("user_id", user.id)
      .is("revoked_at", null)
      .maybeSingle();

    if (membershipError) {
      await client.auth.signOut();
      return {
        success: false,
        error: "We could not verify administrator access. Please try again.",
      };
    }
    if (!membership) {
      await client.auth.signOut();
      return {
        success: false,
        error: "This account does not have administrator access. Use worker sign-in or ask the site owner.",
      };
    }

    return {
      success: true,
      message: "Signed in successfully.",
      redirectTo: "/admin",
    };
  } catch {
    return {
      success: false,
      error: "Administrator sign-in is temporarily unavailable. Please try again.",
    };
  }
}

export async function signOutWorker(): Promise<AuthActionResult> {
  try {
    const client = await createSupabaseServerClient();
    const result = await logoutWithSupabase(client);

    return result.ok
      ? { success: true, message: result.message }
      : { success: false, error: result.message };
  } catch {
    return { success: false, error: "We could not sign you out. Please try again." };
  }
}

export async function requestPasswordReset(formData: FormData): Promise<AuthActionResult> {
  try {
    const client = await createSupabaseServerClient();
    const result = await requestPasswordResetWithSupabase(
      client,
      formString(formData, "email"),
      getPasswordRecoveryRedirectTo(getSupabaseEnvironment()),
    );
    return result.ok
      ? { success: true, message: result.message }
      : { success: false, error: result.message };
  } catch {
    return {
      success: false,
      error: "Password reset is temporarily unavailable. Please try again later.",
    };
  }
}

export async function updatePassword(formData: FormData): Promise<AuthActionResult> {
  try {
    const client = await createSupabaseServerClient();
    const result = await updatePasswordWithSupabase(
      client,
      formString(formData, "password"),
    );
    return result.ok
      ? { success: true, message: result.message }
      : { success: false, error: result.message };
  } catch {
    return {
      success: false,
      error: "We could not update your password. Try again.",
    };
  }
}
