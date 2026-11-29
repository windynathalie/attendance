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

  return (
    <>
      <div className="worker-attendance-actions" role="group" aria-label="Attendance actions">
        <button className="button button-primary" type="button" disabled={locked || hasClockIn || captureKind !== null} onClick={() => setCaptureKind("clock_in")}>
          Clock In
        </button>
        <button className="button button-secondary" type="button" disabled={locked || hasClockOut || captureKind !== null} onClick={() => setCaptureKind("clock_out")}>
          Clock Out
        </button>
      </div>
      {captureKind && <AttendanceCapture eventKind={captureKind} onCancel={() => setCaptureKind(null)} initialTime={initialTime} timeZone={timeZone} />}
    </>
  );
}
