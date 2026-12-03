"use server";

import { createHash, randomUUID } from "node:crypto";
import { decode } from "jpeg-js";
import { revalidatePath } from "next/cache";
import { requireWorker } from "@/lib/auth/guards";
import { validateCapturePayload } from "@/lib/attendance/capture-validation";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export type AttendanceActionState = { error?: string; success?: string };
export type WorkerCorrectionActionState = AttendanceActionState & {
  fieldErrors?: Partial<Record<"decision" | "clockIn" | "clockOut", string>>;
};

const captureFields = new Set(["eventKind", "latitude", "longitude", "accuracyMeters", "idempotencyKey", "photo"]);

function value(formData: FormData, key: string): string {
  const item = formData.get(key);
  return typeof item === "string" ? item.trim() : "";
}

export async function recordAttendance(formData: FormData): Promise<AttendanceActionState> {
  for (const field of formData.keys()) {
    if (!captureFields.has(field) || formData.getAll(field).length !== 1) {
      return { error: "Invalid attendance request. Refresh the page and try again." };
    }
  }
  const kind = value(formData, "eventKind");
  const latitude = Number(value(formData, "latitude") || NaN);
  const longitude = Number(value(formData, "longitude") || NaN);
  const accuracyMeters = Number(value(formData, "accuracyMeters") || NaN);
  const idempotencyKey = value(formData, "idempotencyKey");
  const photo = formData.get("photo");
  if ((kind !== "clock_in" && kind !== "clock_out") || !(photo instanceof File)) {
    return { error: "Capture a live photo and choose a valid attendance action." };
  }
  const invalid = validateCapturePayload({ latitude, longitude, accuracyMeters, idempotencyKey, photo });
  if (invalid) return { error: invalid };

  try {
    const { user } = await requireWorker();
    const bytes = new Uint8Array(await photo.arrayBuffer());
    try {
      const image = decode(bytes, {
        useTArray: true,
        formatAsRGBA: false,
        tolerantDecoding: false,
        maxResolutionInMP: 8,
        maxMemoryUsageInMB: 64,
      });
      if (!image.width || !image.height) throw new Error("Empty image");
    } catch {
      return { error: "Capture a valid JPEG attendance photo." };
    }
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const objectKey = `${user.id}/${randomUUID()}.jpg`;
    const client = createSupabaseServiceClient();
    const evidence = client.storage.from("attendance-evidence");
    const { error: uploadError } = await evidence.upload(objectKey, bytes, {
      contentType: photo.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (uploadError) return { error: "The attendance photo could not be securely uploaded. Try again." };

    const { data, error } = await client.rpc("worker_record_attendance", {
      p_user_id: user.id,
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
      // A transport error can occur after commit. Only clean up confirmed SQL rejections.
      if (/^(22|23|42|P0)[0-9A-Z]{3}$/.test(error.code)) await evidence.remove([objectKey]);
      return { error: safeAttendanceError(error.message) };
    }

    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      return { error: "Attendance could not be confirmed. Refresh and try again." };
    }
    if (rows[0].photo_object_key && rows[0].photo_object_key !== objectKey) {
      await evidence.remove([objectKey]);
    }
    revalidatePath("/worker");
    const attendanceStatus = rows[0]?.attendance_status as string | undefined;
    const success = attendanceStatus === "needs_correction"
      ? "Both times are recorded, but their order needs administrator correction."
      : attendanceStatus === "pending_review"
        ? "Both attendance times are recorded and awaiting administrator review."
        : kind === "clock_in"
          ? "Clock-in recorded. Clock out at the end of your workday."
          : "Clock-out recorded. Ask an administrator to correct the missing clock-in.";
    return { success };
  } catch {
    return { error: "Attendance is temporarily unavailable. Try again in a moment." };
  }
}

function safeAttendanceError(message: string): string {
  if (/site settings|location rules/i.test(message)) return "The site administrator has not finished attendance setup.";
  if (message === "Attendance photo already submitted") return "This attendance photo was already submitted. Capture a new photo.";
  if (message === "Attendance request key already used") return "Capture a new photo and try again.";
  if (/outside the attendance site boundary|accuracy exceeds|no longer|already recorded|requires administrator correction|clock-out.*clock-in|clock-in.*clock-out/i.test(message)) return message;
  return "Attendance could not be recorded. Refresh and try again.";
}

export async function submitWorkerCorrection(_state: WorkerCorrectionActionState, data: FormData): Promise<WorkerCorrectionActionState> {
  const assignmentId = value(data, "assignmentId");
  const decision = value(data, "decision");
  const clockIn = value(data, "clockIn");
  const clockOut = value(data, "clockOut");
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(assignmentId)) {
    return { error: "This correction is unavailable. Refresh the page and try again." };
  }
  if (decision !== "present" && decision !== "absent") {
    return { fieldErrors: { decision: "Select Present or Absent." } };
  }
  if (decision === "present") {
    const fieldErrors: NonNullable<WorkerCorrectionActionState["fieldErrors"]> = {};
    if (!timePattern.test(clockIn)) fieldErrors.clockIn = clockIn ? "Enter clock-in in HH:mm format." : "Enter a clock-in time.";
    if (!timePattern.test(clockOut)) fieldErrors.clockOut = clockOut ? "Enter clock-out in HH:mm format." : "Enter a clock-out time.";
    if (fieldErrors.clockIn || fieldErrors.clockOut) return { fieldErrors };
    if (clockIn >= clockOut) return { fieldErrors: { clockOut: "Clock-out must be later than clock-in." } };
  }

  try {
    const { client } = await requireWorker();
    const { error } = await client.rpc("worker_submit_attendance_correction", {
      p_assignment_id: assignmentId,
      p_decision: decision,
      p_clock_in_local: decision === "present" ? clockIn : null,
      p_clock_out_local: decision === "present" ? clockOut : null,
    });
    if (error) return { error: "The correction could not be sent. Check that the correction period is still open." };
    revalidatePath("/worker");
    return { success: "Correction sent for administrator approval." };
  } catch {
    return { error: "Could not send the correction. Sign in and try again." };
  }
}
