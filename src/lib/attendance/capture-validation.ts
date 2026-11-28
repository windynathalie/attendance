export const MAX_ATTENDANCE_PHOTO_BYTES = 10 * 1024 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export type CapturePayload = {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  idempotencyKey: string;
  photo: File;
};

export function validateCapturePayload(payload: CapturePayload): string | null {
  if (
    !Number.isFinite(payload.latitude) || payload.latitude < -90 || payload.latitude > 90 ||
    !Number.isFinite(payload.longitude) || payload.longitude < -180 || payload.longitude > 180 ||
    !Number.isFinite(payload.accuracyMeters) || payload.accuracyMeters < 0
  ) return "Allow a valid device location before recording attendance.";
  if (!/^[0-9a-f-]{36}$/i.test(payload.idempotencyKey)) return "Refresh the page and try again.";
  if (!allowedTypes.has(payload.photo.type) || payload.photo.size < 1 || payload.photo.size > MAX_ATTENDANCE_PHOTO_BYTES) {
    return "Use a JPEG, PNG, or WebP photo up to 10 MB.";
  }
  return null;
}
