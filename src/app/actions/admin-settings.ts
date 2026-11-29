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

function rupiahAmount(data: FormData, name: string): number {
  const value = text(data, name);
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.00)?$/.test(value)) return Number.NaN;
  return Number(value.replaceAll(",", "").replace(/\.00$/, ""));
}

function isDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTime(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return Boolean(match && Number(match[1]) < 24 && Number(match[2]) < 60);
}

type BreakInput = { label: string; starts_at_local: string; ends_at_local: string; is_paid: boolean };

function parseBreaks(data: FormData): BreakInput[] | null {
  let value: unknown;
  try {
    value = JSON.parse(text(data, "breaksJson"));
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length > 8) return null;

  const breaks: BreakInput[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    if (typeof record.label !== "string" || typeof record.starts_at_local !== "string"
      || typeof record.ends_at_local !== "string" || typeof record.is_paid !== "boolean") return null;
    breaks.push({
      label: record.label.trim(),
      starts_at_local: record.starts_at_local,
      ends_at_local: record.ends_at_local,
      is_paid: record.is_paid,
    });
  }
  return breaks;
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
  const builderWage = rupiahAmount(data, "builderWage");
  const laborerWage = rupiahAmount(data, "laborerWage");
  const breaks = parseBreaks(data);
  if (!isDateOnly(effectiveFrom) || !siteName || !timezone || !isTime(scheduleStart) || !isTime(scheduleEnd) || !text(data, "latitude") || !text(data, "longitude") ||
      !text(data, "radiusMeters") || !text(data, "maxAccuracyMeters") || !text(data, "payableMinutes") || !text(data, "minimumMinutes") ||
      !text(data, "builderWage") || !text(data, "laborerWage") ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isInteger(radiusMeters) ||
      !Number.isInteger(maxAccuracyMeters) || !Number.isInteger(payableMinutes) || !Number.isInteger(minimumMinutes) ||
      !Number.isSafeInteger(builderWage) || !Number.isSafeInteger(laborerWage) || builderWage < 0 || laborerWage < 0 ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 || radiusMeters < 10 || radiusMeters > 1000 ||
      maxAccuracyMeters < 1 || maxAccuracyMeters > 100 || payableMinutes < 1 || payableMinutes > 1440 || minimumMinutes < 0 ||
      minimumMinutes > payableMinutes || scheduleEnd <= scheduleStart) {
    return { error: "Complete every site, schedule, and wage field with valid values." };
  }
  if (!breaks) return { error: "Review the break fields. Add complete break times or remove the incomplete break." };
  if (breaks.some((item) => !item.label || item.label.length > 80 || !/^\d{2}:\d{2}$/.test(item.starts_at_local)
    || !isTime(item.starts_at_local) || !isTime(item.ends_at_local) || item.ends_at_local <= item.starts_at_local
    || item.starts_at_local < scheduleStart || item.ends_at_local > scheduleEnd)) {
    return { error: "Breaks must have a name and fit within work hours." };
  }
  if (breaks.some((item, index) => breaks.slice(index + 1).some((other) => item.starts_at_local < other.ends_at_local && other.starts_at_local < item.ends_at_local))) {
    return { error: "Breaks cannot overlap. Adjust the times or remove one of the breaks." };
  }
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

