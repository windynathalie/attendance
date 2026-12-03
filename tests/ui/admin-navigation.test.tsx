// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminNavigation } from "../../src/components/admin/admin-navigation";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/app/actions/logout", () => ({
  signOutAdminAndRedirect: vi.fn(),
  signOutAndRedirect: vi.fn(),
}));

describe("AdminNavigation", () => {
  afterEach(cleanup);

  it("opens quick access with home, back, and sign-out actions", async () => {
    const user = userEvent.setup();
    render(<AdminNavigation back={{ href: "/admin/workers", label: "Back to workers" }} />);
    const actions = within(screen.getByRole("group", { name: "Admin quick access" }));
    const toggle = actions.getByRole("button", { name: "Show quick access actions" });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(actions.getByRole("link", { name: "Go to admin home" })).toHaveAttribute("href", "/admin");
    expect(actions.getByRole("link", { name: "Back to workers" })).toHaveAttribute("href", "/admin/workers");
    expect(actions.getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  it("shows sign-out directly on the admin homepage", () => {
    render(<AdminNavigation isHomepage />);
    const actions = within(screen.getByRole("group", { name: "Admin quick access" }));

    expect(actions.getByRole("button", { name: "Sign out" })).toBeVisible();
    expect(actions.queryByRole("button", { name: "Show quick access actions" })).not.toBeInTheDocument();
  });
});
