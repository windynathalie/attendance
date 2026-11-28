import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mocks.getUser },
    from: mocks.from,
  }),
}));

import {
  AuthorizationGuardError,
  requireAdmin,
  requireUser,
  requireWorker,
} from "../../../src/lib/auth/guards";

const verifiedUser = {
  id: "user-1",
  email: "worker@example.test",
  email_confirmed_at: "2026-11-28T00:00:00.000Z",
};

function makeQuery(result: { data: unknown; error: unknown | null }) {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  return query;
}

describe("server authorization guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: verifiedUser }, error: null });
  });

  it("rejects a request without a verified Supabase user", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(requireUser()).rejects.toMatchObject<Partial<AuthorizationGuardError>>({
      code: "unauthenticated",
    });
  });

  it("rejects an unconfirmed account", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { ...verifiedUser, email_confirmed_at: null } },
      error: null,
    });

    await expect(requireUser()).rejects.toMatchObject<Partial<AuthorizationGuardError>>({
      code: "email_unconfirmed",
    });
  });

  it("denies a pending worker even when the caller is authenticated", async () => {
    const query = makeQuery({
      data: { id: "worker-1", auth_user_id: "user-1", status: "pending", worker_type: null },
      error: null,
    });
    mocks.from.mockReturnValue(query);

    await expect(requireWorker()).rejects.toMatchObject<Partial<AuthorizationGuardError>>({
      code: "worker_ineligible",
    });
    expect(mocks.from).toHaveBeenCalledWith("workers");
    expect(query.eq).toHaveBeenCalledWith("auth_user_id", "user-1");
  });

  it("returns only the active worker linked to the verified user", async () => {
    const worker = {
      id: "worker-1",
      auth_user_id: "user-1",
      status: "active",
      worker_type: "builder",
    };
    const query = makeQuery({ data: worker, error: null });
    mocks.from.mockReturnValue(query);

    await expect(requireWorker()).resolves.toMatchObject({ worker, user: { id: "user-1" } });
    expect(query.eq).toHaveBeenCalledWith("auth_user_id", "user-1");
    expect(query.eq).not.toHaveBeenCalledWith("id", expect.anything());
  });

  it("denies a user without an active admin membership", async () => {
    const query = makeQuery({ data: null, error: null });
    mocks.from.mockReturnValue(query);

    await expect(requireAdmin()).rejects.toMatchObject<Partial<AuthorizationGuardError>>({
      code: "admin_required",
    });
    expect(mocks.from).toHaveBeenCalledWith("admin_memberships");
    expect(query.eq).toHaveBeenCalledWith("user_id", "user-1");
  });

  it("returns the verified actor when an active admin membership exists", async () => {
    const query = makeQuery({
      data: { user_id: "user-1", revoked_at: null },
      error: null,
    });
    mocks.from.mockReturnValue(query);

    await expect(requireAdmin()).resolves.toMatchObject({ user: { id: "user-1" } });
    expect(query.is).toHaveBeenCalledWith("revoked_at", null);
  });
});
