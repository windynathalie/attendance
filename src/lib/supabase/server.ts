import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createBackendFetch } from "@/lib/network/backend-request-error";
import { getSupabaseEnvironment, getSupabasePublicConfig } from "./auth";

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
