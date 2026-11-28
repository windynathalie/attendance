import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getEmailConfirmationDestination,
  getSupabaseEnvironment,
  getSupabaseSiteOrigin,
} from "@/lib/supabase/auth";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  let siteOrigin: string;
  try {
    siteOrigin = getSupabaseSiteOrigin(getSupabaseEnvironment());
  } catch {
    return new Response("Email confirmation is not configured.", { status: 503 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const tokenHash = request.nextUrl.searchParams.get("token_hash");
    const code = request.nextUrl.searchParams.get("code");
    const result = tokenHash
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" })
      : code
        ? await supabase.auth.exchangeCodeForSession(code)
        : { error: new Error("Confirmation token is missing") };

    return NextResponse.redirect(
      getEmailConfirmationDestination(siteOrigin, !result.error),
    );
  } catch {
    return NextResponse.redirect(getEmailConfirmationDestination(siteOrigin, false));
  }
}
