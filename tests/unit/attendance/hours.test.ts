import { describe, expect, it } from "vitest";
import { calculateAttendanceHours } from "../../../src/lib/attendance/hours";

const at = (time: string) => Date.parse(`2026-11-28T${time}:00+07:00`);

describe("calculateAttendanceHours", () => {
  const schedule = {
    scheduleStart: at("08:00"),
    scheduleEnd: at("17:00"),
    unpaidBreaks: [{ start: at("12:00"), end: at("13:00") }],
    minimumPayableSeconds: 8 * 60 * 60,
  };

  it("counts only scheduled overlap after unpaid breaks", () => {
    expect(
      calculateAttendanceHours({
        ...schedule,
        clockInAt: at("07:30"),
        clockOutAt: at("17:30"),
      }),
    ).toEqual({
      actualElapsedSeconds: 10 * 60 * 60,
      countedPayableSeconds: 8 * 60 * 60,
      belowMinimum: false,
    });
  });

  it("deducts only the part of an unpaid break inside attendance", () => {
    expect(
      calculateAttendanceHours({
        ...schedule,
        clockInAt: at("11:30"),
        clockOutAt: at("13:30"),
      }).countedPayableSeconds,
    ).toBe(60 * 60);
  });

  it("counts zero when attendance is entirely outside the schedule", () => {
    expect(
      calculateAttendanceHours({
        ...schedule,
        clockInAt: at("06:00"),
        clockOutAt: at("07:00"),
      }).countedPayableSeconds,
    ).toBe(0);
  });

  it("does not double-deduct overlapping unpaid breaks", () => {
    expect(
      calculateAttendanceHours({
        ...schedule,
        unpaidBreaks: [
          { start: at("12:00"), end: at("13:00") },
          { start: at("12:30"), end: at("13:30") },
        ],
        clockInAt: at("08:00"),
        clockOutAt: at("17:00"),
      }).countedPayableSeconds,
    ).toBe(7.5 * 60 * 60);
  });

  it("rejects a non-positive attendance interval", () => {
    expect(() =>
      calculateAttendanceHours({
        ...schedule,
        clockInAt: at("08:00"),
        clockOutAt: at("08:00"),
      }),
    ).toThrow("clockOutAt must be after clockInAt");
  });
});
