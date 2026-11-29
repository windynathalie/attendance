"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireWorker } from "@/lib/auth/guards";
import { validateCapturePayload } from "@/lib/attendance/capture-validation";

export type AttendanceActionState = { error?: string; success?: string };

function value(formData: FormData, key: string): string {
  const item = formData.get(key);
  return typeof item === "string" ? item.trim() : "";
}

export async function recordAttendance(formData: FormData): Promise<AttendanceActionState> {
  const kind = value(formData, "eventKind");
  const latitude = Number(value(formData, "latitude"));
  const longitude = Number(value(formData, "longitude"));
  const accuracyMeters = Number(value(formData, "accuracyMeters"));
  const idempotencyKey = value(formData, "idempotencyKey");
  const photo = formData.get("photo");
  if ((kind !== "clock_in" && kind !== "clock_out") || !(photo instanceof File)) {
    return { error: "Capture a live photo and choose a valid attendance action." };
  }
  const invalid = validateCapturePayload({ latitude, longitude, accuracyMeters, idempotencyKey, photo });
  if (invalid) return { error: invalid };

  let objectKey = "";
  try {
    const { client, worker, user } = await requireWorker();
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const extension = photo.type === "image/jpeg" ? "jpg" : photo.type === "image/png" ? "png" : "webp";
    objectKey = `${user.id}/${randomUUID()}.${extension}`;
    const { error: uploadError } = await client.storage.from("attendance-evidence").upload(objectKey, bytes, {
      contentType: photo.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (uploadError) return { error: "The attendance photo could not be securely uploaded. Try again." };

    const { data, error } = await client.rpc("worker_record_attendance", {
      p_event_kind: kind,
      p_latitude: latitude,
      p_longitude: longitude,
      p_accuracy_meters: accuracyMeters,
      p_idempotency_key: idempotencyKey,
      p_object_key: objectKey,
      p_photo_sha256_hex: sha256,
      p_content_type: photo.type,
      p_byte_size: bytes.byteLength,
    });
    if (error) {
      await client.storage.from("attendance-evidence").remove([objectKey]);
      return { error: safeAttendanceError(error.message) };
    }

    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      await client.storage.from("attendance-evidence").remove([objectKey]);
      return { error: "Attendance could not be confirmed. Refresh and try again." };
    }
    const { data: acceptedEvent } = await client.from("attendance_events")
      .select("photo_object_key")
      .eq("worker_id", worker.id)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (acceptedEvent?.photo_object_key !== objectKey) {
      await client.storage.from("attendance-evidence").remove([objectKey]);
    }
    revalidatePath("/worker");
    revalidatePath("/worker/history");
    const attendanceStatus = rows[0]?.attendance_status as string | undefined;
    const success = attendanceStatus === "needs_correction"
      ? "Both times are recorded, but their order needs administrator correction."
      : attendanceStatus === "pending_review"
        ? "Both attendance times are recorded and awaiting administrator review."
        : `${kind === "clock_in" ? "Clock-in" : "Clock-out"} recorded. Add the other event to complete attendance.`;
    return { success };
  } catch {
    if (objectKey) {
      try {
        const { client } = await requireWorker();
        await client.storage.from("attendance-evidence").remove([objectKey]);
      } catch { /* The upload expires under the site's storage retention policy. */ }
    }
    return { error: "Attendance is temporarily unavailable. Try again in a moment." };
  }
}

function safeAttendanceError(message: string): string {
  if (/site settings|schedule is not configured|wage settings/i.test(message)) return "The site administrator has not finished attendance setup.";
  if (/outside the attendance site boundary|accuracy exceeds|eligible clock-in|no eligible clock-in|no longer|already recorded|requires administrator correction/i.test(message)) return message;
  return "Attendance could not be recorded. Refresh and try again.";
}
