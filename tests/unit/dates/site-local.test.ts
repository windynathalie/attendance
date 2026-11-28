import { describe, expect, it } from "vitest";
import { dateInTimeZone, timeZoneLabel } from "@/lib/dates/site-local";

describe("site-local dates", () => {
  it("uses the configured zone for the work date across UTC midnight", () => {
    expect(dateInTimeZone(new Date("2026-11-28T17:30:00Z"), "Asia/Jakarta")).toBe("2026-11-29");
    expect(dateInTimeZone(new Date("2026-11-28T17:30:00Z"), "America/Los_Angeles")).toBe("2026-11-28");
  });

  it("labels times in the configured zone", () => {
    expect(timeZoneLabel(new Date("2026-11-28T17:30:00Z"), "Asia/Jakarta")).toBe("GMT+7");
  });
});
