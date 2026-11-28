import type { ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AuthorizationGuardError, requireAdmin } from "@/lib/auth/guards";

export default async function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  await connection();
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AuthorizationGuardError && error.code === "admin_required") {
      redirect("/worker");
    }
    redirect("/login");
  }

  return children;
}
