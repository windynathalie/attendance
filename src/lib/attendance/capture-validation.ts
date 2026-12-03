export const MAX_ATTENDANCE_PHOTO_BYTES = 10 * 1024 * 1024;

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
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(payload.idempotencyKey)) return "Refresh the page and try again.";
  if (payload.photo.type !== "image/jpeg" || payload.photo.size < 1 || payload.photo.size > MAX_ATTENDANCE_PHOTO_BYTES) {
    return "Use a camera JPEG photo up to 10 MB.";
  }
  return null;
}
