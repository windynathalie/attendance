import AuthForm from "../auth-form";
import { signInAdmin } from "../../actions/auth";

export default function AdminSignInPage() {
  return <AuthForm mode="admin-login" action={signInAdmin} />;
}
