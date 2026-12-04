// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuthForm from "../../src/app/(auth)/auth-form";
import SignInChoicePage from "../../src/app/(auth)/sign-in/page";

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

vi.mock("@/app/actions/logout", () => ({
  signOutAdminAndRedirect: vi.fn(),
  signOutAndRedirect: vi.fn(),
}));

afterEach(cleanup);

describe("worker authentication form", () => {
  it.each([
    { mode: "login", fields: ["Password"] },
    { mode: "admin-login", fields: ["Password"] },
    { mode: "register", fields: ["Password"] },
    { mode: "reset-password", fields: ["New password", "Confirm password"] },
  ] as const)("toggles each password independently in $mode", async ({ mode, fields }) => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(<AuthForm mode={mode} action={action} />);

    for (const field of fields) {
      const input = screen.getByLabelText(field, { exact: true });
      expect(input).toHaveAttribute("type", "password");
      await user.type(input, "some-password");
      await user.tab();
      expect(screen.getByRole("button", { name: `Show ${field.toLowerCase()}` })).toHaveFocus();
      await user.keyboard("{Enter}");

      expect(input).toHaveAttribute("type", "text");
      for (const otherField of fields.filter((name) => name !== field)) {
        expect(screen.getByLabelText(otherField, { exact: true })).toHaveAttribute("type", "password");
      }

      await user.click(screen.getByRole("button", { name: `Hide ${field.toLowerCase()}` }));
      expect(input).toHaveAttribute("type", "password");
      expect(input).toHaveValue("some-password");
    }

    expect(action).not.toHaveBeenCalled();
  });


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

  it("renders the login form and offers a path to worker registration", async () => {
    const user = userEvent.setup();
    render(<AuthForm mode="login" action={vi.fn()} />);

    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /full name/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show quick access actions" }));
    expect(screen.getByRole("link", { name: "Register" })).toHaveAttribute("href", "/register");
  });

  it("clearly labels the administrator sign-in route and its destination", async () => {
    const user = userEvent.setup();
    const action = vi.fn().mockResolvedValue({
      success: true,
      message: "Signed in successfully.",
      redirectTo: "/admin",
    });
    render(<AuthForm mode="admin-login" action={action} />);

    expect(screen.getByRole("heading", { name: "Administrator sign in" })).toBeInTheDocument();
    expect(screen.getByText(/use the account the site owner gave administrator access/i)).toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: /email/i }), "admin@example.test");
    await user.type(screen.getByLabelText(/^password$/i), "some-password");
    await user.click(screen.getByRole("button", { name: /sign in to admin panel/i }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/admin"));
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

  it("offers worker, administrator, and password reset routes from sign in", () => {
    render(<SignInChoicePage />);

    const choices = screen.getByRole("navigation", { name: "Sign in as" });
    expect(within(choices).getByRole("link", { name: /^Worker/ })).toHaveAttribute("href", "/login");
    expect(within(choices).getByRole("link", { name: /^Admin/ })).toHaveAttribute("href", "/admin-sign-in");
    expect(screen.getByRole("link", { name: "Reset it here" })).toHaveAttribute("href", "/forgot-password");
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

  it.each([false, true])("offers floating navigation on the email reset page (invalid link: %s)", async (invalidLink) => {
    const user = userEvent.setup();
    render(<AuthForm mode="reset-password" action={vi.fn()} invalidLink={invalidLink} />);

    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show quick access actions" }));

    const navigation = within(screen.getByRole("group", { name: "Page navigation" }));
    expect(navigation.getByRole("link", { name: "Homepage" })).toHaveAttribute("href", "/");
    expect(navigation.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
    expect(navigation.queryByRole("link", { name: "Register" })).not.toBeInTheDocument();
    expect(navigation.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();

    await user.click(navigation.getByRole("button", { name: "Close quick access actions" }));
    expect(navigation.queryByRole("link", { name: "Homepage" })).not.toBeInTheDocument();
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
