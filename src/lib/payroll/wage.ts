export type WageCalculationInput = {
  dailyWageRupiah: bigint;
  countedPayableSeconds: bigint;
  scheduledPayableSeconds: bigint;
};

export function calculateEarnedWageRupiah(
  input: WageCalculationInput,
): bigint {
  if (input.dailyWageRupiah < BigInt(0)) {
    throw new Error("dailyWageRupiah must be non-negative");
  }
  if (input.scheduledPayableSeconds <= BigInt(0)) {
    throw new Error("scheduledPayableSeconds must be positive");
  }
  if (input.countedPayableSeconds < BigInt(0)) {
    throw new Error("countedPayableSeconds must be non-negative");
  }
  if (input.countedPayableSeconds > input.scheduledPayableSeconds) {
    throw new Error(
      "countedPayableSeconds cannot exceed scheduledPayableSeconds",
    );
  }

  const numerator = input.dailyWageRupiah * input.countedPayableSeconds;
  return (numerator + input.scheduledPayableSeconds / BigInt(2)) /
    input.scheduledPayableSeconds;
}
