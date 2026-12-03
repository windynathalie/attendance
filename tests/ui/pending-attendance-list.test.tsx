// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { PendingAttendanceList } from "@/components/admin/pending-attendance-list";

vi.mock("@/app/actions/pending-attendance", () => ({
  decidePendingAttendance: vi.fn(),
  loadPendingAttendance: vi.fn(),
  selectAllPendingAttendance: vi.fn(),
}));

afterEach(cleanup);

it("omits workers whose pending clocks have no evidence", () => {
  render(<PendingAttendanceList initialPage={{ page: 1, pageCount: 1, totalClocks: 1, rows: [{
    id: "ayu-day", worker_id: "ayu", full_name: "Ayu",
    work_date: "2026-12-01", work_timezone: "Asia/Jakarta",
    clock_in_at: "2026-12-01T01:00:00Z", clock_out_at: null,
    in_pending: true, out_pending: false, evidence: [],
  }] }} />);

  expect(screen.queryByRole("button", { name: "Ayu" })).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.getByText("No clocks awaiting approval.")).toBeVisible();
});

it("toggles each worker's details independently and retains clock selection", async () => {
  const user = userEvent.setup();
  const rows = ["Ayu", "Bima"].map((name) => ({
    id: `${name}-day`,
    worker_id: name,
    full_name: name,
    work_date: "2026-12-01",
    work_timezone: "Asia/Jakarta",
    clock_in_at: "2026-12-01T01:00:00Z",
    clock_out_at: null,
    in_pending: true,
    out_pending: false,
    evidence: [{ clock: "clock_in" as const, url: "https://example.test/evidence" }],
  }));
  render(<PendingAttendanceList initialPage={{ page: 1, pageCount: 1, totalClocks: 2, rows }} />);

  const ayu = screen.getByRole("button", { name: "Ayu", expanded: false });
  const bima = screen.getByRole("button", { name: "Bima", expanded: false });
  expect(screen.queryByRole("checkbox", { name: /Detail Clock In, Ayu/ })).not.toBeInTheDocument();

  await user.click(ayu);
  expect(screen.queryByRole("heading", { name: "Detail Clock Out" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("checkbox", { name: /Detail Clock In, Ayu/ }));
  await user.click(bima);
  expect(ayu).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("checkbox", { name: /Detail Clock In, Bima/ })).toBeVisible();

  await user.click(ayu);
  expect(screen.queryByRole("checkbox", { name: /Detail Clock In, Ayu/ })).not.toBeInTheDocument();
  expect(bima).toHaveAttribute("aria-expanded", "true");
  await user.click(ayu);
  expect(screen.getByRole("checkbox", { name: /Detail Clock In, Ayu/ })).toBeChecked();
});

it("hides Approve while entering a rejection reason and restores it on Cancel", async () => {
  const user = userEvent.setup();
  render(<PendingAttendanceList initialPage={{ page: 1, pageCount: 1, totalClocks: 1, rows: [{
    id: "ayu-day", worker_id: "ayu", full_name: "Ayu",
    work_date: "2026-12-01", work_timezone: "Asia/Jakarta",
    clock_in_at: "2026-12-01T01:00:00Z", clock_out_at: null,
    in_pending: true, out_pending: false,
    evidence: [{ clock: "clock_in", url: "https://example.test/evidence" }],
  }] }} />);

  await user.click(screen.getByRole("button", { name: "Ayu" }));
  await user.click(screen.getByRole("checkbox", { name: /Detail Clock In, Ayu/ }));
  expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();

  await user.click(screen.getByRole("button", { name: "Reject" }));
  expect(screen.getByRole("textbox", { name: "Reason to reject" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
});
