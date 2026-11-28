import { describe, expect, it } from "vitest";
import { validateCapturePayload } from "@/lib/attendance/capture-validation";

const payload = (overrides: Partial<Parameters<typeof validateCapturePayload>[0]> = {}) => ({
  latitude: -6.2,
  longitude: 106.8,
  accuracyMeters: 12,
  idempotencyKey: "d2f804f0-1234-4567-8910-abcdefabcdef",
  photo: new File([new Uint8Array([1, 2, 3])], "capture.jpg", { type: "image/jpeg" }),
  ...overrides,
});

describe("validateCapturePayload", () => {
  it("accepts a location, UUID key and bounded image", () => expect(validateCapturePayload(payload())).toBeNull());
  it("rejects malformed coordinates", () => expect(validateCapturePayload(payload({ latitude: 91 }))).toMatch(/location/));
  it("rejects non-camera file formats", () => expect(validateCapturePayload(payload({ photo: new File(["x"], "x.gif", { type: "image/gif" }) }))).toMatch(/JPEG/));
  it("rejects a missing idempotency key", () => expect(validateCapturePayload(payload({ idempotencyKey: "" }))).toMatch(/Refresh/));
});
