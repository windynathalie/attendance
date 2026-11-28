import { describe, expect, it } from "vitest";
import { describeWorkerStatus } from "../../../src/lib/auth/worker-status";

describe("describeWorkerStatus", () => {
  it("explains that a pending registration needs administrator review", () => {
    expect(describeWorkerStatus("pending")).toEqual({
      label: "Pending review",
      description: "Your registration is waiting for an administrator to review it.",
      canAttend: false,
    });
  });

  it("allows attendance only for an active approved worker", () => {
    expect(describeWorkerStatus("active")).toEqual({
      label: "Approved",
      description: "Your account is approved for attendance.",
      canAttend: true,
    });
  });

  it.each(["rejected", "deactivated", "deleted"] as const)(
    "keeps a %s worker ineligible",
    (status) => {
      expect(describeWorkerStatus(status).canAttend).toBe(false);
    },
  );
});
