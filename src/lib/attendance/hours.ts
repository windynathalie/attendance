export type TimeInterval = { start: number; end: number };

export type AttendanceHoursInput = {
  clockInAt: number;
  clockOutAt: number;
  scheduleStart: number;
  scheduleEnd: number;
  unpaidBreaks: TimeInterval[];
  minimumPayableSeconds: number;
};

export type AttendanceHours = {
  actualElapsedSeconds: number;
  countedPayableSeconds: number;
  belowMinimum: boolean;
};

function assertInterval(interval: TimeInterval, name: string): void {
  if (
    !Number.isFinite(interval.start) ||
    !Number.isFinite(interval.end) ||
    interval.end <= interval.start
  ) {
    throw new Error(`${name} must have a finite end after its start`);
  }
}

export function calculateAttendanceHours(
  input: AttendanceHoursInput,
): AttendanceHours {
  if (!Number.isFinite(input.clockInAt) || !Number.isFinite(input.clockOutAt)) {
    throw new Error("attendance timestamps must be finite");
  }
  if (input.clockOutAt <= input.clockInAt) {
    throw new Error("clockOutAt must be after clockInAt");
  }

  assertInterval(
    { start: input.clockInAt, end: input.clockOutAt },
    "attendance interval",
  );
  assertInterval(
    { start: input.scheduleStart, end: input.scheduleEnd },
    "schedule interval",
  );

  if (
    !Number.isFinite(input.minimumPayableSeconds) ||
    input.minimumPayableSeconds < 0
  ) {
    throw new Error("minimumPayableSeconds must be a non-negative number");
  }

  const actualElapsedSeconds = Math.floor(
    (input.clockOutAt - input.clockInAt) / 1000,
  );
  const scheduledStart = Math.max(input.clockInAt, input.scheduleStart);
  const scheduledEnd = Math.min(input.clockOutAt, input.scheduleEnd);
  let scheduledMilliseconds = Math.max(0, scheduledEnd - scheduledStart);

  const breaks = input.unpaidBreaks
    .map((breakInterval, index) => {
      assertInterval(breakInterval, `unpaidBreaks[${index}]`);
      return {
        start: Math.max(scheduledStart, breakInterval.start),
        end: Math.min(scheduledEnd, breakInterval.end),
      };
    })
    .filter((breakInterval) => breakInterval.end > breakInterval.start)
    .sort((left, right) => left.start - right.start);

  let mergedStart: number | null = null;
  let mergedEnd: number | null = null;
  let unpaidMilliseconds = 0;

  for (const breakInterval of breaks) {
    if (mergedStart === null || mergedEnd === null) {
      mergedStart = breakInterval.start;
      mergedEnd = breakInterval.end;
      continue;
    }

    if (breakInterval.start <= mergedEnd) {
      mergedEnd = Math.max(mergedEnd, breakInterval.end);
      continue;
    }

    unpaidMilliseconds += mergedEnd - mergedStart;
    mergedStart = breakInterval.start;
    mergedEnd = breakInterval.end;
  }

  if (mergedStart !== null && mergedEnd !== null) {
    unpaidMilliseconds += mergedEnd - mergedStart;
  }

  scheduledMilliseconds = Math.max(0, scheduledMilliseconds - unpaidMilliseconds);
  const countedPayableSeconds = Math.floor(scheduledMilliseconds / 1000);

  return {
    actualElapsedSeconds,
    countedPayableSeconds,
    belowMinimum: countedPayableSeconds < input.minimumPayableSeconds,
  };
}
