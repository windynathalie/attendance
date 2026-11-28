import { describe, expect, it } from "vitest";
import { validateLocation } from "../../../src/lib/attendance/geofence";

const site = { latitude: -6.2088, longitude: 106.8456 };

describe("validateLocation", () => {
  it("accepts an accurate fix at the configured site", () => {
    expect(
      validateLocation({
        point: site,
        accuracyMeters: 5,
        site,
        radiusMeters: 100,
        maximumAccuracyMeters: 30,
      }),
    ).toEqual({ valid: true, distanceMeters: 0 });
  });

  it("rejects a fix whose reported accuracy exceeds the configured limit", () => {
    expect(
      validateLocation({
        point: site,
        accuracyMeters: 31,
        site,
        radiusMeters: 100,
        maximumAccuracyMeters: 30,
      }),
    ).toEqual({ valid: false, reason: "accuracy_exceeded" });
  });

  it("rejects a point outside the configured site radius", () => {
    expect(
      validateLocation({
        point: { latitude: -6.21, longitude: 106.8456 },
        accuracyMeters: 5,
        site,
        radiusMeters: 100,
        maximumAccuracyMeters: 30,
      }),
    ).toEqual({ valid: false, reason: "outside_geofence" });
  });

  it("rejects malformed coordinates and configuration", () => {
    expect(
      validateLocation({
        point: { latitude: 100, longitude: 0 },
        accuracyMeters: 5,
        site,
        radiusMeters: 100,
        maximumAccuracyMeters: 30,
      }),
    ).toEqual({ valid: false, reason: "invalid_location_data" });
  });
});
