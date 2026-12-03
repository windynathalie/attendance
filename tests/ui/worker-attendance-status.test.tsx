// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import WorkerHomePage from "@/app/worker/page";

const { attendance, corrections } = vi.hoisted(() => ({ attendance: vi.fn(), corrections: vi.fn((): unknown[] => []) }));

vi.mock("@/app/actions/logout", () => ({ signOutAndRedirect: vi.fn() }));
vi.mock("@/components/admin/admin-quick-access", () => ({ AdminQuickAccess: () => null }));
vi.mock("@/components/attendance/server-clock", () => ({ ServerClock: () => null }));
vi.mock("@/components/attendance/worker-attendance-actions", () => ({ WorkerAttendanceActions: () => null }));
vi.mock("@/app/actions/attendance", () => ({ submitWorkerCorrection: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "worker-user" } } }) },
    from: (table: string) => {
      const query = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: async () => ({
          data: table === "workers" ? { id: "worker-id", full_name: "Worker", status: "active" } : attendance(),
        }),
        order: async () => ({ data: [] }),
      };
      return query;
    },
    rpc: (name: string) => name === "worker_get_site_context"
      ? Promise.resolve({ data: [{ timezone: "Asia/Bangkok" }] })
      : { order: () => ({ range: async (from: number, to: number) => {
        const rows = corrections();
        return { data: rows.slice(from, to + 1), count: rows.length };
      } }) },
  }),
}));

afterEach(() => {
  cleanup();
  attendance.mockReset();
  corrections.mockReset();
});

const clockIn = "2026-12-03T01:00:00Z";
const clockOut = "2026-12-03T10:00:00Z";

it.each([
  ["rejected", clockOut, clockIn, null, null, clockOut, "Approved", "Rejected"],
  ["rejected", clockOut, null, clockIn, clockOut, null, "Rejected", "Approved"],
  ["in_progress", null, null, null, null, null, "Pending review", "Not recorded yet"],
  ["approved", clockOut, null, null, null, null, "Approved", "Approved"],
])("shows separate clock statuses for a %s day", async (
  status, clockOutAt, inApproved, inRejected, outApproved, outRejected, inLabel, outLabel,
) => {
  attendance.mockReturnValue({
    status,
    work_timezone: "Asia/Bangkok",
    clock_in_at: clockIn,
    clock_out_at: clockOutAt,
    clock_in_approved_at: inApproved,
    clock_in_rejected_at: inRejected,
    clock_out_approved_at: outApproved,
    clock_out_rejected_at: outRejected,
    rejection_reason: "Photo is unclear",
  });

  render(await WorkerHomePage({ searchParams: Promise.resolve({}) }));

  expect(within(screen.getByText("Clock In").parentElement!).getByText(inLabel)).toBeTruthy();
  expect(within(screen.getByText("Clock Out").parentElement!).getByText(outLabel)).toBeTruthy();
  for (const [clock, label] of [["Clock In", inLabel], ["Clock Out", outLabel]]) {
    const card = within(screen.getByText(clock!).parentElement!);
    expect(card.getByText("Time:")).toBeTruthy();
    expect(card.getByText("Status:")).toBeTruthy();
    expect(Boolean(card.queryByText("Reason:"))).toBe(label === "Rejected");
    expect(Boolean(card.queryByText("Photo is unclear"))).toBe(label === "Rejected");
  }
});

it("shows the empty state when there is no assignment", async () => {
  render(await WorkerHomePage({ searchParams: Promise.resolve({}) }));

  expect(screen.getByRole("heading", { name: "Attendance Corrections" })).toBeTruthy();
  expect(screen.getByText("No attendance corrections assigned.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Submit correction" })).toBeNull();
});

it("shows the English correction form for an open assignment and the review status for a submitted one", async () => {
  const now = Date.now();
  const assignment = {
    id: "assigned-date", work_date: "2026-12-01", timezone: "Asia/Bangkok",
    opens_at: new Date(now - 60_000).toISOString(), closes_at: new Date(now + 60_000).toISOString(),
    status: "assigned",
  };
  corrections.mockReturnValue([assignment, { ...assignment, id: "submitted-date", work_date: "2026-11-30", status: "submitted" }]);

  render(await WorkerHomePage({ searchParams: Promise.resolve({}) }));

  const assignedDate = screen.getByRole("button", { name: "Tuesday, 01 December 2026" });
  expect(assignedDate.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(assignedDate);
  expect(assignedDate.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("option", { name: "Present" })).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: "Attendance status" }), { target: { value: "present" } });
  const clockInField = screen.getByRole<HTMLInputElement>("textbox", { name: "Clock-in" });
  const clockOutField = screen.getByRole<HTMLInputElement>("textbox", { name: "Clock-out" });
  expect(clockInField.getAttribute("aria-haspopup")).toBe("dialog");
  expect(clockOutField.getAttribute("aria-haspopup")).toBe("dialog");
  expect(clockInField.value).toBe("");
  expect(clockOutField.value).toBe("");
  expect(screen.getByRole("button", { name: "Submit correction" })).toBeTruthy();
  expect(screen.getByText("Pending approval", { exact: false })).toBeTruthy();
  const pagination = within(screen.getByRole("navigation", { name: "Attendance corrections pagination" }));
  expect(pagination.getByText("Page 1 of 1")).toBeTruthy();
  expect(pagination.getByRole<HTMLButtonElement>("button", { name: "Previous" }).disabled).toBe(true);
  expect(pagination.getByRole<HTMLButtonElement>("button", { name: "Next" }).disabled).toBe(true);
});

it("shows the final correction page and links back to the previous page", async () => {
  corrections.mockReturnValue(Array.from({ length: 11 }, (_, index) => ({
    id: `assignment-${index}`, work_date: `2026-11-${String(index + 1).padStart(2, "0")}`,
    timezone: "Asia/Bangkok", opens_at: "2026-11-01T00:00:00Z", closes_at: "2026-12-01T00:00:00Z",
    status: "submitted",
  })));

  render(await WorkerHomePage({ searchParams: Promise.resolve({ correctionsPage: "2" }) }));

  const section = within(screen.getByRole("region", { name: "Attendance Corrections" }));
  expect(section.getAllByRole("listitem")).toHaveLength(1);
  expect(section.getByText("Page 2 of 2")).toBeTruthy();
  expect(section.getByRole("link", { name: "Previous" }).getAttribute("href")).toBe("/worker?correctionsPage=1#corrections-title");
  expect(section.getByRole<HTMLButtonElement>("button", { name: "Next" }).disabled).toBe(true);
});
