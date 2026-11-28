import { describe, expect, it } from "vitest";
import { shouldRefreshSupabaseSession } from "../../../src/lib/supabase/proxy";

describe("shouldRefreshSupabaseSession", () => {
  it.each(["/worker", "/worker/history", "/auth/confirm", "/auth/reset-callback"])(
    "refreshes Supabase cookies for %s",
    (pathname) => {
      expect(shouldRefreshSupabaseSession(pathname)).toBe(true);
    },
  );

  it.each(["/", "/login", "/register", "/forgot-password", "/_next/static/app.js"])(
    "does not run for %s",
    (pathname) => {
      expect(shouldRefreshSupabaseSession(pathname)).toBe(false);
    },
  );
});
