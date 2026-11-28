export type WorkerStatus =
  | "pending"
  | "active"
  | "rejected"
  | "deactivated"
  | "deleted";

export type WorkerType = "builder" | "laborer";

export type AttendanceEligibilityInput = {
  emailConfirmed: boolean;
  worker: {
    status: WorkerStatus;
    workerType: WorkerType | null;
  } | null;
};

export type AttendanceAccessResult =
  | { allowed: true }
  | {
      allowed: false;
      reason:
        | "email_unconfirmed"
        | "worker_not_linked"
        | "worker_not_active"
        | "worker_type_unassigned";
    };

export function getAttendanceAccess(
  input: AttendanceEligibilityInput,
): AttendanceAccessResult {
  if (!input.emailConfirmed) {
    return { allowed: false, reason: "email_unconfirmed" };
  }

  if (!input.worker) {
    return { allowed: false, reason: "worker_not_linked" };
  }

  if (input.worker.status !== "active") {
    return { allowed: false, reason: "worker_not_active" };
  }

  if (!input.worker.workerType) {
    return { allowed: false, reason: "worker_type_unassigned" };
  }

  return { allowed: true };
}
