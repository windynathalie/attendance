import { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type VerifiedUser = {
  id: string;
  email: string | null;
  fullName: string | null;
};

export type ActiveWorker = {
  id: string;
  auth_user_id: string;
  status: "active";
  worker_type: "builder" | "laborer";
};

export class AuthorizationGuardError extends Error {
  constructor(
    public readonly code:
      | "unauthenticated"
      | "email_unconfirmed"
      | "worker_ineligible"
      | "admin_required",
    message: string,
  ) {
    super(message);
    this.name = "AuthorizationGuardError";
  }
}

export async function requireUser(): Promise<{
  client: SupabaseServerClient;
  user: VerifiedUser;
}> {
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.getUser();
  const user = data.user;

  if (error || !user) {
    throw new AuthorizationGuardError("unauthenticated", "Sign in to continue.");
  }
  if (!user.email_confirmed_at) {
    throw new AuthorizationGuardError("email_unconfirmed", "Confirm your email to continue.");
  }

  return {
    client,
    user: {
      id: user.id,
      email: user.email ?? null,
      fullName: typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name.trim() || null
        : null,
    },
  };
}

export async function requireWorker(): Promise<{
  client: SupabaseServerClient;
  user: VerifiedUser;
  worker: ActiveWorker;
}> {
  const { client, user } = await requireUser();
  const { data: worker, error } = await client
    .from("workers")
    .select("id, auth_user_id, status, worker_type")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (
    error ||
    !worker ||
    worker.status !== "active" ||
    (worker.worker_type !== "builder" && worker.worker_type !== "laborer")
  ) {
    throw new AuthorizationGuardError("worker_ineligible", "An approved active worker account is required.");
  }

  return { client, user, worker: worker as ActiveWorker };
}

export async function requireAdmin(): Promise<{
  client: SupabaseServerClient;
  user: VerifiedUser;
}> {
  const { client, user } = await requireUser();
  const { data: membership, error } = await client
    .from("admin_memberships")
    .select("user_id")
    .eq("user_id", user.id)
    .is("revoked_at", null)
    .maybeSingle();

  if (error || !membership) {
    throw new AuthorizationGuardError("admin_required", "Administrator access is required.");
  }

  return { client, user };
}
