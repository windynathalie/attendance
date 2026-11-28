import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getAuthCallbackDestination,
  getSupabaseEnvironment,
  getSupabaseSiteOrigin,
} from "@/lib/supabase/auth";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  let siteOrigin: string;
  try {
    siteOrigin = getSupabaseSiteOrigin(getSupabaseEnvironment());
  } catch {
    return new Response("Password recovery is not configured.", { status: 503 });
  }

  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  if (!code && !tokenHash) {
    return NextResponse.redirect(getAuthCallbackDestination(siteOrigin, false));
  }

  try {
    const supabase = await createSupabaseServerClient();
    const result = tokenHash
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
      : await supabase.auth.exchangeCodeForSession(code!);
    return NextResponse.redirect(getAuthCallbackDestination(siteOrigin, !result.error));
  } catch {
    return NextResponse.redirect(getAuthCallbackDestination(siteOrigin, false));
  }
}
