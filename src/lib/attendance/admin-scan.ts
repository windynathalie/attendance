export type AttendanceScanRow = {
  worker_id: string;
  worker_name: string;
  worker_type: "builder" | "laborer";
  work_date: string;
  timezone: string;
  attendance_day_id: string | null;
  attendance_status: string | null;
  clock_in_at: string | null;
  clock_out_at: string | null;
  clock_in_approved?: boolean;
  clock_out_approved?: boolean;
  clock_in_pending?: boolean;
  clock_out_pending?: boolean;
  assignment_id: string | null;
  assignment_status: string | null;
  proposed_decision: "present" | "absent" | null;
  proposed_clock_in_at: string | null;
  proposed_clock_out_at: string | null;
  requires_action: boolean;
};

export function payrollAttendanceTimes(row: AttendanceScanRow) {
  return row.assignment_status === "submitted"
    ? { clockIn: row.proposed_clock_in_at, clockOut: row.proposed_clock_out_at }
    : { clockIn: row.clock_in_at, clockOut: row.clock_out_at };
}
