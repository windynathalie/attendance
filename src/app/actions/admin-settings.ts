"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";

export type SettingsActionState = { success: string } | { error: string } | null;

function text(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveSiteSettings(_state: SettingsActionState, data: FormData): Promise<SettingsActionState> {
  const siteName = text(data, "siteName");
  const timezone = text(data, "timezone");
  const coordinates = ["latitude", "longitude", "radiusMeters", "maxAccuracyMeters"].map((name) => text(data, name));
  const [latitude, longitude, radius, accuracy] = coordinates.map(Number);
  if (!siteName || siteName.length > 120 || !timezone || coordinates.some((value) => !value)
      || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || Math.abs(latitude) > 90 || Math.abs(longitude) > 180
      || !Number.isInteger(radius) || radius < 10 || radius > 1000
      || !Number.isInteger(accuracy) || accuracy < 1 || accuracy > 1000) {
    return { error: "Enter valid location rules before saving." };
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    return { error: "Enter a valid IANA time zone, such as Asia/Jakarta." };
  }

  try {
    const { client } = await requireAdmin();
    const { data: rows, error } = await client.rpc("admin_save_location_rules", {
      p_site_name: siteName,
      p_timezone: timezone,
      p_latitude: latitude,
      p_longitude: longitude,
      p_allowed_radius_meters: radius,
      p_max_gps_accuracy_meters: accuracy,
    });
    const saved = rows?.[0];
    if (error || !saved) return { error: "Location rules could not be saved." };
    revalidatePath("/admin/settings");
    revalidatePath("/worker");
    return {
      success: saved.delayed
        ? `Location rules take effect on ${saved.activation_date} at midnight in the currently active time zone.`
        : "Location rules saved and active now.",
    };
  } catch {
    return { error: "Administrator access is required to change location rules." };
  }
}
