// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ decideWorkerRegistration: vi.fn() }));
vi.mock("@/app/actions/admin-workers", () => ({ decideWorkerRegistration: mocks.decideWorkerRegistration }));

import { RegistrationDecisionForms } from "../../src/components/admin/registration-decision-forms";

describe("RegistrationDecisionForms", () => {
  afterEach(cleanup);
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.decideWorkerRegistration.mockResolvedValue({ success: true, message: "Worker approved." });
  });

  it("offers only the two admin-owned worker categories", async () => {
    const user = userEvent.setup();
    render(<RegistrationDecisionForms workerId="worker-1" onSuccess={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Approve" }));

    expect(screen.getByRole("combobox", { name: "Worker category" })).toHaveValue("");
    expect(screen.getByRole("option", { name: "Builder" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Laborer" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /manager/i })).not.toBeInTheDocument();
  });

  it("submits the worker and category to the approval action", async () => {
    const user = userEvent.setup();
    render(<RegistrationDecisionForms workerId="worker-1" onSuccess={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Approve" }));

    await user.selectOptions(screen.getByRole("combobox", { name: "Worker category" }), "builder");
    await user.click(screen.getByRole("button", { name: "Approve worker" }));

    expect(mocks.decideWorkerRegistration).toHaveBeenCalledTimes(1);
    const payload = mocks.decideWorkerRegistration.mock.calls[0][0] as FormData;
    expect(payload.get("workerId")).toBe("worker-1");
    expect(payload.get("decision")).toBe("approve");
    expect(payload.get("workerType")).toBe("builder");
  });

  it("requires a rejection reason and exposes errors accessibly", async () => {
    const user = userEvent.setup();
    render(<RegistrationDecisionForms workerId="worker-1" onSuccess={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Reject" }));

    const reason = screen.getByRole("textbox", { name: "Rejection reason" });
    expect(reason).toBeRequired();
    await user.click(screen.getByRole("button", { name: "Reject registration" }));
    expect(reason).toHaveAccessibleDescription("Enter a rejection reason.");
    expect(mocks.decideWorkerRegistration).not.toHaveBeenCalled();
    await user.type(reason, "Duplicate registration");
    await user.click(screen.getByRole("button", { name: "Reject registration" }));

    expect(mocks.decideWorkerRegistration).toHaveBeenCalledTimes(1);
    const payload = mocks.decideWorkerRegistration.mock.calls[0][0] as FormData;
    expect(payload.get("decision")).toBe("reject");
    expect(payload.get("rejectionReason")).toBe("Duplicate registration");
  });
});
