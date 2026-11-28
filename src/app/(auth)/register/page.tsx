import AuthForm from "../auth-form";
import { registerWorker } from "../../actions/auth";

export default function RegisterPage() {
  return <AuthForm mode="register" action={registerWorker} />;
}
