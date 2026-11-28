import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnvironment, getSupabasePublicConfig } from "./auth";

export function shouldRefreshSupabaseSession(pathname: string): boolean {
  return pathname === "/worker" || pathname.startsWith("/worker/") ||
    pathname === "/auth" || pathname.startsWith("/auth/");
}

export async function refreshSupabaseSession(request: NextRequest) {
  if (!shouldRefreshSupabaseSession(request.nextUrl.pathname)) {
    return NextResponse.next({ request });
  }

  const env = getSupabaseEnvironment();
  if (!env.NEXT_PUBLIC_SUPABASE_URL ||
    (!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && !env.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
    return NextResponse.next({ request });
  }

  const { url, publishableKey } = getSupabasePublicConfig(env);
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  await supabase.auth.getClaims();
  return response;
}
