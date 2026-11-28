import AuthForm from "../auth-form";
import { updatePassword } from "../../actions/auth";

type ResetPasswordPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const { error } = await searchParams;

  return (
    <AuthForm
      mode="reset-password"
      action={updatePassword}
      invalidLink={error === "invalid_link"}
    />
  );
}
