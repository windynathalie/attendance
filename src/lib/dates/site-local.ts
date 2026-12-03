export function dateInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function timeZoneLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en", {
    timeZone,
    timeZoneName: "short",
  }).formatToParts(date).find((part) => part.type === "timeZoneName")?.value ?? timeZone;
}

export function dateTimeFromTimeZone(value: string, timeZone: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return;
  const wallTime = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(wallTime)) return;

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  function localValue(instant: number) {
    const { year, month, day, hour, minute } = Object.fromEntries(formatter.formatToParts(instant).map(({ type, value }) => [type, value]));
    return `${year}-${month}-${day}T${hour}:${minute}`;
  }

  const dayInMs = 86_400_000;
  // Offsets on both sides of the requested time detect gaps and repeated hours.
  const offsets = new Set([wallTime - dayInMs, wallTime, wallTime + dayInMs].map((sample) => Date.parse(`${localValue(sample)}:00Z`) - sample));
  const matches = [...offsets].map((offset) => wallTime - offset).filter((instant) => localValue(instant) === value);
  return matches.length === 1 ? new Date(matches[0]) : undefined;
}
