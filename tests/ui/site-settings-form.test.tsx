// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { saveSiteSettings } from "@/app/actions/admin-settings";
import { SiteSettingsForm } from "@/components/admin/site-settings-form";

vi.mock("@/app/actions/admin-settings", () => ({
  saveSiteSettings: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it.each([
  { role: "status", result: { success: "Location rules saved." } },
  { role: "alert", result: { error: "Location rules could not be saved." } },
])("dismisses the save $role after five seconds", async ({ role, result }) => {
  vi.useFakeTimers();
  vi.mocked(saveSiteSettings).mockResolvedValue(result);
  render(<SiteSettingsForm />);
  fireEvent.click(screen.getByText("Set up location rules"));
  const submit = screen.getByRole("button", { name: "Save location rules" });
  await act(async () => {
    fireEvent.submit(submit.closest("form")!);
  });

  act(() => vi.advanceTimersByTime(4_999));
  expect(screen.getByRole(role)).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByRole(role)).not.toBeInTheDocument();
});
