// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { SubmittedCorrectionsList } from "@/components/admin/submitted-corrections-list";
import { decideSubmittedCorrections, loadSubmittedCorrections, selectAllSubmittedCorrections } from "@/app/actions/submitted-corrections";

vi.mock("@/app/actions/submitted-corrections", () => ({
  decideSubmittedCorrections: vi.fn(),
  loadSubmittedCorrections: vi.fn(),
  selectAllSubmittedCorrections: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const rows = ["one", "two"].map((id, index) => ({
  id, workerId: "ayu", name: "Ayu", date: `0${index + 1} December 2026`,
  items: [{ key: id, label: "Absent" }],
}));
const page = { page: 1, pageCount: 1, totalItems: 2, rows };

it("selects corrections by date or worker and submits a bulk rejection", async () => {
  const user = userEvent.setup();
  vi.mocked(decideSubmittedCorrections).mockResolvedValue({ succeeded: ["one", "two"], failed: 0 });
  vi.mocked(loadSubmittedCorrections).mockResolvedValue({ page: { ...page, rows: [], totalItems: 0 } });
  const screen = render(<SubmittedCorrectionsList initialPage={page} />);

  await user.click(screen.getByRole("button", { name: "Ayu" }));
  await user.click(screen.getByRole("checkbox", { name: "Absent, Ayu, 01 December 2026" }));
  expect(screen.getByRole("checkbox", { name: "Select Ayu" })).toBePartiallyChecked();
  await user.click(screen.getByRole("checkbox", { name: "Select Ayu" }));
  expect(screen.getByText("2 corrections selected")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Reject" }));
  expect(screen.getByRole("button", { name: "Confirm Reject" })).toBeDisabled();
  await user.type(screen.getByRole("textbox", { name: "Reason to reject" }), "Check dates");
  await user.click(screen.getByRole("button", { name: "Confirm Reject" }));

  expect(decideSubmittedCorrections).toHaveBeenCalledWith(["one", "two"], "reject", "Check dates");
  expect(await screen.findByText("2 corrections rejected.")).toBeVisible();
});

it("selects corrections across pages and retains only still-pending failures after bulk approval", async () => {
  const user = userEvent.setup();
  vi.mocked(selectAllSubmittedCorrections)
    .mockResolvedValueOnce({ keys: ["one", "two"] })
    .mockResolvedValueOnce({ keys: ["two"] });
  vi.mocked(decideSubmittedCorrections).mockResolvedValue({ succeeded: ["one"], failed: 1 });
  vi.mocked(loadSubmittedCorrections).mockResolvedValue({ page: { ...page, rows: rows.slice(1), totalItems: 1 } });
  const screen = render(<SubmittedCorrectionsList initialPage={{ ...page, pageCount: 2, rows: rows.slice(0, 1) }} />);

  await user.click(screen.getByRole("checkbox", { name: "Select all pending corrections" }));
  expect(await screen.findByText("2 corrections selected")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Approve" }));

  expect(decideSubmittedCorrections).toHaveBeenCalledWith(["one", "two"], "approve", "");
  expect(await screen.findByText("1 correction approved. 1 could not be processed.")).toBeVisible();
  expect(await screen.findByText("1 correction selected")).toBeVisible();
});
