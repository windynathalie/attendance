import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createSupabaseServerClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));

import { signInAdmin } from "../../../src/app/actions/auth";

function makeForm() {
  const formData = new FormData();
  formData.set("email", "admin@example.com");
  formData.set("password", "correct-horse-battery");
  return formData;
}

function makeMembershipQuery(data: unknown, error: unknown = null) {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
  };
  return query;
}

describe("signInAdmin", () => {
  const signInWithPassword = vi.fn();
  const getUser = vi.fn();
  const signOut = vi.fn();
  const from = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createSupabaseServerClient.mockResolvedValue({
      auth: { signInWithPassword, getUser, signOut },
      from,
    });
    signInWithPassword.mockResolvedValue({ error: null });
    getUser.mockResolvedValue({
      data: { user: { id: "admin-user", email_confirmed_at: "2026-11-28T00:00:00Z" } },
      error: null,
    });
    signOut.mockResolvedValue({ error: null });
  });

  it("sends a confirmed admin directly to the admin registrations page", async () => {
    const query = makeMembershipQuery({ user_id: "admin-user" });
    from.mockReturnValue(query);

    await expect(signInAdmin(makeForm())).resolves.toEqual({
      success: true,
      message: "Signed in successfully.",
      redirectTo: "/admin/registrations",
    });
    expect(query.select).toHaveBeenCalledWith("user_id");
    expect(query.eq).toHaveBeenCalledWith("user_id", "admin-user");
    expect(query.is).toHaveBeenCalledWith("revoked_at", null);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("signs out a worker account and explains it has no admin access", async () => {
    from.mockReturnValue(makeMembershipQuery(null));

    await expect(signInAdmin(makeForm())).resolves.toEqual({
      success: false,
      error: "This account does not have administrator access. Use worker sign-in or ask the site owner.",
    });
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("does not query the admin role when the password is incorrect", async () => {
    signInWithPassword.mockResolvedValue({ error: new Error("invalid credentials") });

    const result = await signInAdmin(makeForm());

    expect(result).toEqual({ success: false, error: "Email or password is incorrect." });
    expect(from).not.toHaveBeenCalled();
  });
});
