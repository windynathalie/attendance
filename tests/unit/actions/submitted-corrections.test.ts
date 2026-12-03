import { beforeEach, expect, it, vi } from "vitest";
import { decideSubmittedCorrections } from "@/app/actions/submitted-corrections";

const { rpc, revalidatePath } = vi.hoisted(() => ({ rpc: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: async () => ({ client: { rpc } }) }));
vi.mock("next/cache", () => ({ revalidatePath }));

const first = "00000000-0000-4000-8000-000000000001";
const second = "00000000-0000-4000-8000-000000000002";
const third = "00000000-0000-4000-8000-000000000003";

beforeEach(() => vi.resetAllMocks());

it("applies the same rejection reason once per correction and continues past stale assignments", async () => {
  rpc.mockResolvedValueOnce({ error: null })
    .mockResolvedValueOnce({ error: { code: "55000" } })
    .mockResolvedValueOnce({ error: null });

  expect(await decideSubmittedCorrections([first, second, first, third], "reject", " Check dates "))
    .toEqual({ succeeded: [first, third], failed: 1 });
  expect(rpc.mock.calls).toEqual([first, second, third].map((id) => ["admin_review_attendance_correction", {
    p_assignment_id: id, p_decision: "reject", p_rejection_reason: "Check dates",
  }]));
  expect(revalidatePath).toHaveBeenCalledWith("/admin/attendance/pending-approval/submitted-corrections");
  expect(revalidatePath).toHaveBeenCalledWith("/admin/attendance/pending-approval/clocks");
  expect(revalidatePath).toHaveBeenCalledWith("/worker");
});

it("validates rejection reasons before applying any changes", async () => {
  expect(await decideSubmittedCorrections([first], "reject", " "))
    .toEqual({ error: "Enter a rejection reason of 1 to 2,000 characters." });
  expect(rpc.mock.calls).toHaveLength(0);
});
