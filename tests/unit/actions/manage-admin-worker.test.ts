import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn(), rpc: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { manageAdminWorker } from "../../../src/app/actions/admin-workers";

const workerId = "10000000-0000-0000-0000-000000000001";
function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("manageAdminWorker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ user: { id: "admin-1" }, client: { rpc: mocks.rpc } });
    mocks.rpc.mockResolvedValue({ data: workerId, error: null });
  });

  it("rejects invalid worker IDs and actions before database access", async () => {
    const invalidId = await manageAdminWorker(form({ workerId: "invalid", action: "deactivate" }));
    const invalidAction = await manageAdminWorker(form({ workerId, action: "promote" }));
    expect(invalidId.success).toBe(false);
    expect(invalidAction.success).toBe(false);
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
  });

  it("requires a valid category and effective date for category changes", async () => {
    const invalidType = await manageAdminWorker(form({ workerId, action: "change_category", workerType: "manager", effectiveFrom: "2026-11-29", reason: "Role change" }));
    const invalidDate = await manageAdminWorker(form({ workerId, action: "change_category", workerType: "builder", effectiveFrom: "29/11/2026", reason: "Role change" }));
    expect(invalidType.success).toBe(false);
    expect(invalidDate.success).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("sends only validated lifecycle data to the admin RPC", async () => {
    const result = await manageAdminWorker(form({
      workerId,
      action: "change_category",
      workerType: "builder",
      effectiveFrom: "2026-11-29",
      reason: "Promoted to builder",
      actorId: "forged-user-id",
    }));

    expect(result.success).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("admin_manage_worker", {
      p_worker_id: workerId,
      p_action: "change_category",
      p_worker_type: "builder",
      p_effective_from: "2026-11-29",
      p_reason: "Promoted to builder",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/workers");
  });
});
