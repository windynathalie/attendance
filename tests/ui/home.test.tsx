// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import Home from "../../src/app/page";

describe("public home page", () => {
  it("introduces the attendance service and offers sign-in and worker registration", () => {
    render(<Home />);

    expect(screen.getByText("Workforce Attendance")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Attendance, made clear.", level: 1 })).toBeVisible();
    expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute("href", "/register");
    expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/sign-in");
  });

  it("does not present prototype counts as live attendance data", () => {
    render(<Home />);
    expect(screen.queryByText(/active builders|approved wages/i)).toBeNull();
    expect(screen.queryByText(/Rp\s?\d/i)).toBeNull();
  });
});
