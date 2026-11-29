"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function signOutCurrentSession(): Promise<boolean> {
  let failed = false;
  try {
    const client = await createSupabaseServerClient();
    const { error } = await client.auth.signOut();
    failed = Boolean(error);
  } catch {
    failed = true;
  }
  return failed;
}

export async function signOutAndRedirect(): Promise<void> {
  const failed = await signOutCurrentSession();
  redirect(failed ? "/?error=signout" : "/");
}

export async function signOutAdminAndRedirect(): Promise<void> {
  const failed = await signOutCurrentSession();
  redirect(failed ? "/?error=signout" : "/");
}
