import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { createBackendFetch } from "@/lib/network/backend-request-error";
import { getSupabaseEnvironment, getSupabasePublicConfig } from "./auth";

export function createSupabaseServiceClient() {
  const { url } = getSupabasePublicConfig(getSupabaseEnvironment());
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) throw new Error("Configure a server-only Supabase secret key for attendance recording.");

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: createBackendFetch(fetch.bind(globalThis)) },
  });
}

export async function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabasePublicConfig(getSupabaseEnvironment());
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    global: { fetch: createBackendFetch(fetch.bind(globalThis)) },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. Auth Server Actions can.
          // A proxy/session-refresh flow will be needed before pages rely on refreshes.
        }
      },
    },
  });
}
