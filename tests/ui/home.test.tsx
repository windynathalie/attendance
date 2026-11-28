// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import Home from "../../src/app/page";

describe("public home page", () => {
  it("introduces the attendance service and offers sign-in and worker registration", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: /workforce attendance/i, level: 1 }),
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole("link", { name: /register as a worker/i })
        .every((link) => link.getAttribute("href") === "/register"),
    ).toBe(true);
    expect(
      screen.getAllByRole("link")
        .filter((link) => link.textContent?.trim() === "Sign in")
        .every((link) => link.getAttribute("href") === "/login"),
    ).toBe(true);
    expect(screen.getByText("Admin sign in").closest("a")).toHaveAttribute("href", "/admin-sign-in");
  });

  it("does not present prototype counts as live attendance data", () => {
    render(<Home />);
    expect(screen.queryByText(/active builders|approved wages/i)).toBeNull();
    expect(screen.queryByText(/Rp\s?\d/i)).toBeNull();
  });
});
