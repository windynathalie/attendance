"use client";

import { useState } from "react";
import { AttendanceCapture } from "@/components/attendance/attendance-capture";

type EventKind = "clock_in" | "clock_out";

type Props = {
  hasClockIn: boolean;
  hasClockOut: boolean;
  locked?: boolean;
  initialTime: string;
  timeZone: string;
};

export function WorkerAttendanceActions({ hasClockIn, hasClockOut, locked = false, initialTime, timeZone }: Props) {
  const [captureKind, setCaptureKind] = useState<EventKind | null>(null);
  const [clockInBlocked, setClockInBlocked] = useState(false);

  return (
    <>
      <div className="worker-attendance-actions" role="group" aria-label="Attendance actions">
        <button className="button button-primary" type="button" disabled={locked || hasClockIn || captureKind !== null} onClick={() => {
          if (hasClockOut) setClockInBlocked(true);
          else setCaptureKind("clock_in");
        }}>
          Clock In
        </button>
        <button className="button button-secondary" type="button" disabled={locked || hasClockOut || captureKind !== null} onClick={() => setCaptureKind("clock_out")}>
          Clock Out
        </button>
      </div>
      {clockInBlocked && <p className="attendance-time-error" role="alert">Clock-out is already recorded. Ask an administrator to correct this attendance record.</p>}
      {captureKind && <AttendanceCapture eventKind={captureKind} onCancel={() => setCaptureKind(null)} initialTime={initialTime} timeZone={timeZone} />}
    </>
  );
}
