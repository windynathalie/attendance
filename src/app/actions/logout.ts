"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signOutAndRedirect(): Promise<void> {
  let failed = false;
  try {
    const client = await createSupabaseServerClient();
    const { error } = await client.auth.signOut();
    failed = Boolean(error);
  } catch {
    failed = true;
  }
  redirect(failed ? "/worker?error=signout" : "/login?status=signed-out");
}
