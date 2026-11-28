import AuthForm from "../auth-form";
import { requestPasswordReset } from "../../actions/auth";

export default function ForgotPasswordPage() {
  return <AuthForm mode="reset-request" action={requestPasswordReset} />;
}
