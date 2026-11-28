import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/guards", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { decideWorkerRegistration } from "../../../src/app/actions/admin-workers";

const workerId = "10000000-0000-0000-0000-000000000001";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("decideWorkerRegistration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({
      user: { id: "admin-1" },
      client: { rpc: mocks.rpc },
    });
    mocks.rpc.mockResolvedValue({ data: workerId, error: null });
  });

  it("rejects malformed worker IDs without calling the database", async () => {
    const result = await decideWorkerRegistration(form({
      workerId: "not-a-uuid",
      decision: "approve",
      workerType: "builder",
    }));

    expect(result.success).toBe(false);
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("requires a valid admin selected category for approval", async () => {
    const result = await decideWorkerRegistration(form({ workerId, decision: "approve", workerType: "manager" }));

    expect(result.success).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("passes only the validated decision to the admin-authorized RPC", async () => {
    const result = await decideWorkerRegistration(form({
      workerId,
      decision: "approve",
      workerType: "builder",
      actorId: "forged-user-id",
    }));

    expect(result.success).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("admin_decide_worker", {
      p_worker_id: workerId,
      p_decision: "approve",
      p_worker_type: "builder",
      p_rejection_reason: null,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/registrations");
  });

  it("requires a reason for rejection", async () => {
    const result = await decideWorkerRegistration(form({ workerId, decision: "reject", rejectionReason: "  " }));

    expect(result.success).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("returns a generic error if the RPC fails", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error("sensitive database detail") });

    const result = await decideWorkerRegistration(form({ workerId, decision: "reject", rejectionReason: "Duplicate" }));

    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).not.toContain("sensitive database detail");
  });
});
