// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { AdminNavigation } from "../../src/components/admin/admin-navigation";

describe("AdminNavigation", () => {
  afterEach(cleanup);

  it("keeps every admin destination available from the shared navigation", () => {
    render(<AdminNavigation currentPath="/admin/registrations" />);
    const navigation = within(screen.getByRole("navigation", { name: "Administrator" }));

    expect(navigation.getByRole("link", { name: "Registrations" })).toHaveAttribute("href", "/admin/registrations");
    expect(navigation.getByRole("link", { name: "Workers" })).toHaveAttribute("href", "/admin/workers");
    expect(navigation.getByRole("link", { name: "Attendance" })).toHaveAttribute("href", "/admin/attendance");
    expect(navigation.getByRole("link", { name: "Payroll" })).toHaveAttribute("href", "/admin/payroll");
    expect(navigation.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/admin/settings");
    expect(navigation.getByRole("link", { name: "Worker view" })).toHaveAttribute("href", "/worker");
    expect(navigation.getByRole("link", { name: "Registrations" })).toHaveAttribute("aria-current", "page");
    expect(navigation.getByRole("link", { name: "Workers" })).not.toHaveAttribute("aria-current");
  });

  it("marks the currently selected section", () => {
    render(<AdminNavigation currentPath="/admin/payroll" />);
    const navigation = within(screen.getByRole("navigation", { name: "Administrator" }));

    expect(navigation.getByRole("link", { name: "Payroll" })).toHaveAttribute("aria-current", "page");
    expect(navigation.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current");
  });
});
