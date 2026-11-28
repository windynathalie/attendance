import { describe, expect, it } from "vitest";
import { getAttendanceAccess } from "../../../src/lib/auth/authorization";

describe("getAttendanceAccess", () => {
  const activeWorker = { status: "active" as const, workerType: "builder" as const };

  it("allows an email-confirmed active worker with an assigned category", () => {
    expect(
      getAttendanceAccess({
        emailConfirmed: true,
        worker: { status: "active", workerType: "builder" },
      }),
    ).toEqual({ allowed: true });
  });

  it("denies a worker whose email is not confirmed", () => {
    expect(
      getAttendanceAccess({ emailConfirmed: false, worker: activeWorker }),
    ).toEqual({ allowed: false, reason: "email_unconfirmed" });
  });

  it("denies an account without a linked worker", () => {
    expect(
      getAttendanceAccess({ emailConfirmed: true, worker: null }),
    ).toEqual({ allowed: false, reason: "worker_not_linked" });
  });

  it.each(["pending", "rejected", "deactivated", "deleted"] as const)(
    "denies a %s worker",
    (status) => {
      expect(
        getAttendanceAccess({
          emailConfirmed: true,
          worker: { status, workerType: null },
        }),
      ).toEqual({ allowed: false, reason: "worker_not_active" });
    },
  );

  it("denies an active worker with no assigned category", () => {
    expect(
      getAttendanceAccess({
        emailConfirmed: true,
        worker: { status: "active", workerType: null },
      }),
    ).toEqual({ allowed: false, reason: "worker_type_unassigned" });
  });
});
