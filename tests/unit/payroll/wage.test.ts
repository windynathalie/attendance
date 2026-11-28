import { describe, expect, it } from "vitest";
import { calculateEarnedWageRupiah } from "../../../src/lib/payroll/wage";

describe("calculateEarnedWageRupiah", () => {
  it("pays proportionally for approved counted hours", () => {
    expect(
      calculateEarnedWageRupiah({
        dailyWageRupiah: BigInt(150_000),
        countedPayableSeconds: BigInt(7 * 60 * 60),
        scheduledPayableSeconds: BigInt(8 * 60 * 60),
      }),
    ).toBe(BigInt(131_250));
  });

  it("rounds to the nearest whole Rupiah with halves rounded up", () => {
    expect(
      calculateEarnedWageRupiah({
        dailyWageRupiah: BigInt(100),
        countedPayableSeconds: BigInt(1),
        scheduledPayableSeconds: BigInt(8),
      }),
    ).toBe(BigInt(13));
  });

  it("returns zero when no payable time was counted", () => {
    expect(
      calculateEarnedWageRupiah({
        dailyWageRupiah: BigInt(150_000),
        countedPayableSeconds: BigInt(0),
        scheduledPayableSeconds: BigInt(8 * 60 * 60),
      }),
    ).toBe(BigInt(0));
  });

  it("rejects values outside the configured daily schedule", () => {
    expect(() =>
      calculateEarnedWageRupiah({
        dailyWageRupiah: BigInt(150_000),
        countedPayableSeconds: BigInt(9 * 60 * 60),
        scheduledPayableSeconds: BigInt(8 * 60 * 60),
      }),
    ).toThrow("countedPayableSeconds cannot exceed scheduledPayableSeconds");
  });
});
