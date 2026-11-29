// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuthForm from "../../src/app/(auth)/auth-form";

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

afterEach(cleanup);

describe("worker authentication form", () => {
  it("asks for worker registration details without exposing worker category", () => {
    render(<AuthForm mode="register" action={vi.fn()} />);

    expect(screen.getByRole("textbox", { name: /full name/i })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /email/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/worker category|builder|laborer/i)).not.toBeInTheDocument();
  });

  it("shows a returned error accessibly and keeps the entered name", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({ error: "We could not complete registration. Try again." });
    render(<AuthForm mode="register" action={action} />);

    await user.type(screen.getByRole("textbox", { name: /full name/i }), "Maya Putri");
    await user.type(screen.getByRole("textbox", { name: /email/i }), "maya@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "long-enough-password");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not complete registration/i);
    expect(screen.getByRole("textbox", { name: /full name/i })).toHaveValue("Maya Putri");
  });

  it("shows the direct account creation success message", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({
      success: true,
      message: "Account created successfully. An administrator will review your registration.",
    });
    render(<AuthForm mode="register" action={action} />);

    await user.type(screen.getByRole("textbox", { name: /full name/i }), "Maya Putri");
    await user.type(screen.getByRole("textbox", { name: /email/i }), "maya@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "long-enough-password");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/account created successfully/i);
  });

  it("renders the login form and offers a path to worker registration", () => {
    render(<AuthForm mode="login" action={vi.fn()} />);

    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /full name/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /register as a worker/i })).toHaveAttribute("href", "/register");
    expect(screen.getByRole("link", { name: /sign in to admin/i })).toHaveAttribute("href", "/admin-sign-in");
  });

  it("clearly labels the administrator sign-in route and its destination", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({
      success: true,
      message: "Signed in successfully.",
      redirectTo: "/admin/registrations",
    });
    render(<AuthForm mode="admin-login" action={action} />);

    expect(screen.getByRole("heading", { name: "Administrator sign in" })).toBeInTheDocument();
    expect(screen.getByText(/use the account the site owner gave administrator access/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /use worker sign-in/i })).toHaveAttribute("href", "/login");

    await user.type(screen.getByRole("textbox", { name: /email/i }), "admin@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "some-password");
    await user.click(screen.getByRole("button", { name: /sign in to admin panel/i }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/admin/registrations"));
  });

  it("announces successful email confirmation on sign in", () => {
    render(
      <AuthForm
        mode="login"
        action={vi.fn()}
        initialNotice="Your email is confirmed. Sign in to continue."
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(/email is confirmed/i);
  });

  it("navigates only to the fixed worker home destination returned by sign in", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({
      success: true,
      message: "Signed in successfully.",
      redirectTo: "/worker",
    });
    render(<AuthForm mode="login" action={action} />);

    await user.type(screen.getByRole("textbox", { name: /email/i }), "worker@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "some-password");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/worker"));
  });

  it("offers a password reset path from sign in", () => {
    render(<AuthForm mode="login" action={vi.fn()} />);

    expect(screen.getByRole("link", { name: /forgot password/i })).toHaveAttribute("href", "/forgot-password");
  });

  it("shows neutral reset-link feedback returned by the server action", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({
      success: true,
      message: "If an account matches that email, we’ll send a password reset link.",
    });
    render(<AuthForm mode="reset-request" action={action} />);

    await user.type(screen.getByRole("textbox", { name: /email/i }), "person@example.test");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/if an account matches that email/i);
  });

  it("submits matching replacement passwords to the update action", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({ success: true, message: "Password updated." });
    render(<AuthForm mode="reset-password" action={action} />);

    await user.type(screen.getByLabelText(/^new password$/i), "new-secure-password");
    await user.type(screen.getByLabelText(/^confirm password$/i), "new-secure-password");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/password updated/i);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0][0].get("password")).toBe("new-secure-password");
  });

  it("rejects mismatched replacement passwords before calling the server", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(<AuthForm mode="reset-password" action={action} />);

    await user.type(screen.getByLabelText(/^new password$/i), "new-secure-password");
    await user.type(screen.getByLabelText(/^confirm password$/i), "different-password");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/passwords do not match/i);
    expect(action).not.toHaveBeenCalled();
  });
});
