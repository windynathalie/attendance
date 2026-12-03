import { afterEach, expect, it, vi } from "vitest";
import { assignCorrections } from "@/app/actions/admin-attendance";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: async () => ({ client: { rpc } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  rpc.mockReset();
});

it("opens the assignment at send time and uses the site-local deadline", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-03T08:30:00.000Z"));
  rpc.mockResolvedValueOnce({ data: [{ is_active: true, timezone: "Asia/Bangkok" }] });
  rpc.mockResolvedValueOnce({ data: [] });
  const workerId = "00000000-0000-0000-0000-000000000001";

  await assignCorrections("2026-12-02", "2026-12-02", { keys: [`${workerId}/2026-12-02`] }, "2026-12-03", "Asia/Bangkok");

  expect(rpc).toHaveBeenCalledWith("admin_assign_attendance_corrections", {
    p_items: [{ worker_id: workerId, work_date: "2026-12-02" }],
    p_opens_at: "2026-12-03T08:30:00.000Z",
    p_closes_at: "2026-12-03T16:59:59.999Z",
  });
});

it("rejects the current work date after midnight at the site even while UTC is on the previous date", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-02T17:15:00.000Z"));
  rpc.mockResolvedValueOnce({ data: [{ is_active: true, timezone: "Asia/Bangkok" }] });
  const workerId = "00000000-0000-0000-0000-000000000001";

  const result = await assignCorrections(
    "2026-12-02", "2026-12-03",
    { keys: [`${workerId}/2026-12-02`, `${workerId}/2026-12-03`] },
    "2026-12-03", "Asia/Bangkok",
  );

  expect(result).toEqual({ error: "Corrections can only be sent for dates before today in the site time zone." });
  expect(rpc).toHaveBeenCalledTimes(1);
});
