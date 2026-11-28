"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";

export type SettingsActionState = { success: string } | { error: string } | null;

function text(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function number(data: FormData, name: string): number {
  return Number(text(data, name));
}

export async function saveSiteSettings(_state: SettingsActionState, data: FormData): Promise<SettingsActionState> {
  if (text(data, "confirmSettings") !== "yes") return { error: "Confirm that these settings are correct before saving." };
  const effectiveFrom = text(data, "effectiveFrom");
  const siteName = text(data, "siteName");
  const latitude = number(data, "latitude");
  const longitude = number(data, "longitude");
  const radiusMeters = number(data, "radiusMeters");
  const maxAccuracyMeters = number(data, "maxAccuracyMeters");
  const timezone = text(data, "timezone");
  const scheduleStart = text(data, "scheduleStart");
  const scheduleEnd = text(data, "scheduleEnd");
  const payableMinutes = number(data, "payableMinutes");
  const minimumMinutes = number(data, "minimumMinutes");
  const builderWage = number(data, "builderWage");
  const laborerWage = number(data, "laborerWage");
  const breakStart = text(data, "breakStart");
  const breakEnd = text(data, "breakEnd");
  if (!effectiveFrom || !siteName || !timezone || !scheduleStart || !scheduleEnd || !text(data, "latitude") || !text(data, "longitude") ||
      !text(data, "radiusMeters") || !text(data, "maxAccuracyMeters") || !text(data, "payableMinutes") || !text(data, "minimumMinutes") ||
      !text(data, "builderWage") || !text(data, "laborerWage") ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isInteger(radiusMeters) ||
      !Number.isInteger(maxAccuracyMeters) || !Number.isInteger(payableMinutes) || !Number.isInteger(minimumMinutes) ||
      !Number.isSafeInteger(builderWage) || !Number.isSafeInteger(laborerWage) || builderWage < 0 || laborerWage < 0) {
    return { error: "Complete every site, schedule, and wage field with valid values." };
  }
  const breaks = breakStart && breakEnd ? [{ label: text(data, "breakLabel") || "Unpaid break", starts_at_local: breakStart, ends_at_local: breakEnd, is_paid: text(data, "breakIsPaid") === "yes" }] : [];
  try {
    const { client } = await requireAdmin();
    const { error } = await client.rpc("admin_save_site_settings", {
      p_effective_from: effectiveFrom,
      p_site_name: siteName,
      p_latitude: latitude,
      p_longitude: longitude,
      p_radius_meters: radiusMeters,
      p_max_accuracy_meters: maxAccuracyMeters,
      p_timezone: timezone,
      p_schedule_start: scheduleStart,
      p_schedule_end: scheduleEnd,
      p_scheduled_payable_minutes: payableMinutes,
      p_minimum_hours_minutes: minimumMinutes,
      p_breaks: breaks,
      p_builder_daily_wage: builderWage,
      p_laborer_daily_wage: laborerWage,
    });
    if (error) {
      const knownValidationError = /already starts|overlap|cannot be in the past|valid|invalid|cannot|breaks|schedule/i.test(error.message);
      return {
        error: knownValidationError
          ? error.message
          : `Settings could not be saved (${error.code ?? "database error"}). Check the effective date and whether settings already exist for that date.`,
      };
    }
    revalidatePath("/admin/settings");
    revalidatePath("/worker");
    return { success: "Site, schedule, and wage settings saved." };
  } catch {
    return { error: "Administrator access is required to change site settings." };
  }
}

