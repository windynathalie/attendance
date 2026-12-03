// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { AttendanceCorrectionQueue } from "@/components/admin/attendance-correction-queue";

vi.mock("@/app/actions/admin-attendance", () => ({
  assignCorrections: vi.fn(),
  scanCorrections: vi.fn(),
  selectAllCorrections: vi.fn(),
}));

afterEach(cleanup);

it("limits both attendance date fields to the last completed work date", () => {
  const view = render(<AttendanceCorrectionQueue timeZone="Asia/Bangkok" latestWorkDate="2026-12-02" />);
  for (const label of ["Start Date", "End Date"]) {
    const input = view.getByLabelText(label) as HTMLInputElement;
    expect(input).toHaveAttribute("max", "2026-12-02");
    input.value = "2026-12-03";
    expect(input.validity.rangeOverflow).toBe(true);
    input.value = "2026-12-02";
    expect(input.checkValidity()).toBe(true);
  }
});
