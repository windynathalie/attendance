import type { requireAdmin } from "@/lib/auth/guards";
import { dateInTimeZone } from "@/lib/dates/site-local";

export async function getPayrollToday(client: Awaited<ReturnType<typeof requireAdmin>>["client"]) {
  const { data, error } = await client.rpc("admin_get_location_rules");
  if (error) throw error;
  const site = Array.isArray(data)
    ? (data as { is_active: boolean; timezone: string }[]).find((row) => row.is_active)
    : undefined;
  return dateInTimeZone(new Date(), site?.timezone ?? "UTC");
}
