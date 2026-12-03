import { calculateAttendanceHours } from "../attendance/hours";
import { calculateEarnedWageRupiah } from "./wage";

type Category = "builder" | "laborer";
type Schedule = { startTime: string; endTime: string };
type Wages = { tukang: number; buruh: number };
type DayRule = Schedule & { breaks: Schedule[]; wages: Wages };
export type PayrollRules = {
  startDate: string;
  endDate: string;
  days: { date: string; rule: DayRule | null }[];
};
export type PayrollAttendance = {
  workerId: string;
  workerName: string;
  workerType: Category;
  workDate: string;
  timezone: string;
  clockIn: string | null;
  clockOut: string | null;
  status: string;
};
type DayPay = {
  clockIn: string | null;
  clockOut: string | null;
  payableSeconds: number;
  wageRupiah: bigint;
};
type WorkerPay = {
  name: string;
  days: Record<string, DayPay>;
  totalPayableSeconds: number;
  totalWageRupiah: bigint;
};
type Section = {
  type: Category;
  workers: WorkerPay[];
  totalPayableSeconds: number;
  totalWageRupiah: bigint;
};
export type PayrollReport = PayrollRules & {
  sections: Section[];
  totalWageRupiah: bigint;
};

function record(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Format aturan payroll tidak valid.");
  }
  return input as Record<string, unknown>;
}

function date(input: unknown): string {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw new Error("Tanggal payroll tidak valid.");
  }
  const timestamp = Date.parse(input);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== input) {
    throw new Error("Tanggal payroll tidak valid.");
  }
  return input;
}

function time(input: unknown): string {
  if (typeof input !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input)) {
    throw new Error("Jam kerja atau istirahat tidak valid.");
  }
  return input;
}

function wages(input: unknown): number {
  if (typeof input !== "number" || !Number.isSafeInteger(input) || input < 0) {
    throw new Error("Tarif harian harus berupa rupiah bulat yang tidak negatif.");
  }
  return input;
}

function dayRule(input: Record<string, unknown>): DayRule {
  const startTime = time(input.startTime);
  const endTime = time(input.endTime);
  if (endTime <= startTime) throw new Error("Jam selesai harus setelah jam mulai pada tanggal yang sama.");
  if (!Array.isArray(input.breaks)) throw new Error("Isi aturan istirahat untuk jadwal ini.");
  const breaks = input.breaks.map((entry) => {
    const row = record(entry);
    return { startTime: time(row.startTime), endTime: time(row.endTime) };
  }).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const minute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  let unpaid = 0;
  let previousEnd = startTime;
  for (const pause of breaks) {
    if (pause.startTime < previousEnd || pause.endTime <= pause.startTime || pause.endTime > endTime) {
      throw new Error("Istirahat harus berada dalam jam kerja dan tidak boleh tumpang tindih.");
    }
    unpaid += minute(pause.endTime) - minute(pause.startTime);
    previousEnd = pause.endTime;
  }
  if (minute(endTime) - minute(startTime) <= unpaid) {
    throw new Error("Durasi jam kerja setelah istirahat harus lebih dari nol.");
  }
  const tariff = record(input.wages);
  return { startTime, endTime, breaks, wages: { tukang: wages(tariff.tukang), buruh: wages(tariff.buruh) } };
}

export function parsePayrollRules(input: unknown): PayrollRules {
  const source = record(input);
  const startDate = date(source.startDate);
  const endDate = date(source.endDate);
  const dayMilliseconds = 86_400_000;
  const start = Date.parse(startDate);
  const end = Date.parse(endDate);
  if (end < start || end - start >= 7 * dayMilliseconds) {
    throw new Error("Pilih periode payroll 1 sampai 7 hari.");
  }
  if (!Array.isArray(source.holidays)) throw new Error("Daftar hari libur tidak valid.");
  const holidays = new Set(source.holidays.map(date));
  const overrides = record(source.overrides);
  for (const value of [...holidays, ...Object.keys(overrides)]) {
    if (date(value) < startDate || value > endDate) throw new Error("Tanggal pengaturan di luar periode payroll.");
  }
  const universal = dayRule(record(source.universal));
  const days: PayrollRules["days"] = [];
  for (let current = start; current <= end; current += dayMilliseconds) {
    const value = new Date(current).toISOString().slice(0, 10);
    if (holidays.has(value)) {
      days.push({ date: value, rule: null });
      continue;
    }
    const override = Object.hasOwn(overrides, value) ? record(overrides[value]) : {};
    if (("startTime" in override || "endTime" in override) && !("breaks" in override)) {
      throw new Error(`Isi aturan istirahat khusus untuk ${value}.`);
    }
    const tariff = "wages" in override ? record(override.wages) : {};
    days.push({
      date: value,
      rule: dayRule({ ...universal, ...override, wages: { ...universal.wages, ...tariff } }),
    });
  }
  return { startDate, endDate, days };
}

function localTimestamp(format: Intl.DateTimeFormat, millis: number): number {
  const parts = new Map(format.formatToParts(millis).map(({ type, value }) => [type, value]));
  return Date.parse(`${parts.get("year")}-${parts.get("month")}-${parts.get("day")}T${parts.get("hour")}:${parts.get("minute")}:${parts.get("second")}Z`);
}

function toInstant(format: Intl.DateTimeFormat, day: string, timeOfDay: string): number {
  const local = Date.parse(`${day}T${timeOfDay}:00Z`);
  const candidates = [-86_400_000, 0, 86_400_000].map((delta) => {
    const probe = local + delta;
    return local - (localTimestamp(format, probe) - probe);
  }).filter((instant) => localTimestamp(format, instant) === local);
  if (!candidates.length) throw new Error(`Jam ${timeOfDay} tidak tersedia pada ${day} di zona waktu absensi.`);
  return Math.min(...candidates);
}

export function calculatePayroll(rules: PayrollRules, attendance: PayrollAttendance[]): PayrollReport {
  const rulesByDate = new Map(rules.days.map((day) => [day.date, day.rule]));
  const groups = { builder: new Map<string, WorkerPay>(), laborer: new Map<string, WorkerPay>() };
  const seen = new Set<string>();
  const formats = new Map<string, Intl.DateTimeFormat>();
  for (const row of attendance) {
    const rule = rulesByDate.get(row.workDate);
    if (!rule) continue;
    const key = `${row.workerId}/${row.workDate}`;
    if (seen.has(key)) throw new Error(`Absensi ganda pada ${row.workDate}.`);
    seen.add(key);
    const group = groups[row.workerType];
    if (!group) throw new Error(`Kategori pekerja tidak valid pada ${row.workDate}.`);
    const worker = group.get(row.workerId) ?? {
      name: row.workerName, days: {}, totalPayableSeconds: 0, totalWageRupiah: BigInt(0),
    };
    const paid: DayPay = { clockIn: null, clockOut: null, payableSeconds: 0, wageRupiah: BigInt(0) };
    if (row.status !== "absent") {
      if (!row.clockIn || !row.clockOut || row.status !== "approved") {
        throw new Error(`Absensi ${row.workerName} pada ${row.workDate} belum dapat dihitung.`);
      }
      let format = formats.get(row.timezone);
      if (!format) {
        format = new Intl.DateTimeFormat("en-GB", {
          timeZone: row.timezone, year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
        });
        formats.set(row.timezone, format);
      }
      const clockInAt = Date.parse(row.clockIn);
      const clockOutAt = Date.parse(row.clockOut);
      if (![clockInAt, clockOutAt].every((punch) => Number.isFinite(punch) &&
        new Date(localTimestamp(format, punch)).toISOString().slice(0, 10) === row.workDate)) {
        throw new Error(`Jam absensi ${row.workerName} tidak sesuai dengan tanggal kerja ${row.workDate}.`);
      }
      const instant = (value: string) => toInstant(format, row.workDate, value);
      const clockTime = (punch: number) => new Date(localTimestamp(format, punch)).toISOString().slice(11, 16);
      paid.clockIn = clockTime(clockInAt);
      paid.clockOut = clockTime(clockOutAt);
      const scheduleStart = instant(rule.startTime);
      const scheduleEnd = instant(rule.endTime);
      const unpaidBreaks = rule.breaks.map((pause) => ({
        start: instant(pause.startTime), end: instant(pause.endTime),
      }));
      const fullSeconds = (scheduleEnd - scheduleStart -
        unpaidBreaks.reduce((sum, pause) => sum + pause.end - pause.start, 0)) / 1000;
      paid.payableSeconds = calculateAttendanceHours({
        clockInAt, clockOutAt, scheduleStart, scheduleEnd, unpaidBreaks, minimumPayableSeconds: 0,
      }).countedPayableSeconds;
      paid.wageRupiah = calculateEarnedWageRupiah({
        dailyWageRupiah: BigInt(row.workerType === "builder" ? rule.wages.tukang : rule.wages.buruh),
        countedPayableSeconds: BigInt(paid.payableSeconds),
        scheduledPayableSeconds: BigInt(fullSeconds),
      });
    }
    worker.days[row.workDate] = paid;
    worker.totalPayableSeconds += paid.payableSeconds;
    worker.totalWageRupiah += paid.wageRupiah;
    group.set(row.workerId, worker);
  }
  const sections = (["builder", "laborer"] as const).map((type) => {
    const workers = [...groups[type].values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
    return {
      type, workers,
      totalPayableSeconds: workers.reduce((sum, worker) => sum + worker.totalPayableSeconds, 0),
      totalWageRupiah: workers.reduce((sum, worker) => sum + worker.totalWageRupiah, BigInt(0)),
    };
  });
  return {
    ...rules, sections,
    totalWageRupiah: sections.reduce((sum, section) => sum + section.totalWageRupiah, BigInt(0)),
  };
}
