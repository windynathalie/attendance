export type WorkerLifecycleStatus =
  | "pending"
  | "active"
  | "rejected"
  | "deactivated"
  | "deleted";

export type WorkerStatusDescription = {
  label: string;
  description: string;
  canAttend: boolean;
};

const descriptions: Record<WorkerLifecycleStatus, WorkerStatusDescription> = {
  pending: {
    label: "Pending review",
    description: "Your registration is waiting for an administrator to review it.",
    canAttend: false,
  },
  active: {
    label: "Approved",
    description: "Your account is approved for attendance.",
    canAttend: true,
  },
  rejected: {
    label: "Registration not approved",
    description: "An administrator did not approve this registration. Contact the site administrator for help.",
    canAttend: false,
  },
  deactivated: {
    label: "Account inactive",
    description: "This account is not currently active for attendance. Contact the site administrator for help.",
    canAttend: false,
  },
  deleted: {
    label: "Account unavailable",
    description: "This account is not available for attendance. Contact the site administrator for help.",
    canAttend: false,
  },
};

export function describeWorkerStatus(
  status: WorkerLifecycleStatus,
): WorkerStatusDescription {
  return descriptions[status];
}
