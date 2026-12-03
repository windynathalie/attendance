// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { PayrollForm } from "@/components/admin/payroll-actions";

vi.mock("@/components/admin/resolve-attendance-form", () => ({
  ResolveAttendanceList: () => null,
}));

afterEach(cleanup);

it("limits the start date to yesterday across a month boundary", () => {
  render(<PayrollForm today="2026-12-02" />);
  const start = screen.getByLabelText("Start date");
  const end = screen.getByLabelText("End date");

  expect(start).toHaveAttribute("max", "2026-12-01");
  fireEvent.change(start, { target: { value: "2026-12-02" } });
  fireEvent.change(end, { target: { value: "2026-12-01" } });
  expect(screen.getByRole("alert")).toHaveTextContent("Start date must be yesterday or earlier.");
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

  fireEvent.change(start, { target: { value: "2026-11-30" } });
  expect(end).toHaveAttribute("min", "2026-12-01");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getAllByRole("checkbox")).toHaveLength(2);
});

it.each([
  ["Work starts", "08"],
  ["Work ends", "17"],
  ["Break starts", "12"],
  ["Break ends", "13"],
])("opens the 24-hour picker from the %s field", (label, defaultHour) => {
  render(<PayrollForm today="2026-12-09" />);
  const field = screen.getByRole("textbox", { name: label });
  const dialog = field.closest(".form-field")!.querySelector("dialog")!;
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };

  expect(field).toHaveValue(`${defaultHour}:00`);
  fireEvent.click(field);
  const picker = within(screen.getByRole("dialog", { name: label }));
  const hours = within(picker.getByRole("group", { name: "Hours" }));
  expect(hours.getAllByRole("button")).toHaveLength(24);
  expect(hours.getByRole("button", { name: defaultHour, pressed: true })).toBeInTheDocument();
  fireEvent.click(hours.getByRole("button", { name: "23" }));
  fireEvent.click(picker.getByRole("button", { name: /^Minute\s*00$/ }));
  fireEvent.click(within(picker.getByRole("group", { name: "Minutes" })).getByRole("button", { name: "45" }));
  fireEvent.click(picker.getByRole("button", { name: "Set time" }));
  expect(field).toHaveValue("23:45");

  fireEvent.keyDown(field, { key: "Enter" });
  expect(within(picker.getByRole("group", { name: "Hours" })).getByRole("button", { name: "23", pressed: true })).toBeInTheDocument();
  expect(picker.getByRole("button", { name: /^Minute\s*45$/ })).toBeInTheDocument();
  fireEvent.click(picker.getByRole("button", { name: "Cancel" }));
  expect(field).toHaveValue("23:45");
});

it("uses the shared calendar while retaining the payroll period limits", () => {
  render(<PayrollForm today="2026-12-09" />);
  const start = screen.getByLabelText("Start date");
  const end = screen.getByLabelText("End date");
  const generate = screen.getByRole("button", { name: "Generate Payroll" });

  expect(screen.getByText("Enter start date")).toBeInTheDocument();
  expect(screen.getByText("Enter end date")).toBeInTheDocument();
  expect(start).toHaveValue("");
  expect(end).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Builder (Rp)" })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "Laborer (Rp)" })).toHaveValue("");
  expect(end).toHaveAttribute("max", "2026-12-08");
  expect(generate).toBeEnabled();

  fireEvent.change(start, { target: { value: "2026-12-01" } });
  expect(end).toHaveAttribute("min", "2026-12-02");
  fireEvent.change(end, { target: { value: "2026-12-01" } });
  expect(screen.getByRole("alert")).toHaveTextContent("End date must be after the start date.");
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

  fireEvent.change(end, { target: { value: "2026-12-09" } });
  expect(screen.getByRole("alert")).toHaveTextContent("End date must be yesterday or earlier.");
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

  fireEvent.change(end, { target: { value: "2026-12-08" } });
  expect(screen.getByRole("alert")).toHaveTextContent("2 to 7 days");
  expect(generate).toBeEnabled();

  fireEvent.change(end, { target: { value: "2026-12-07" } });
  expect(screen.getAllByRole("checkbox")).toHaveLength(7);
  expect(generate).toBeEnabled();
});
