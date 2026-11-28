import AuthForm from "../auth-form";
import { signInWorker } from "../../actions/auth";

type LoginPageProps = {
  searchParams: Promise<{ confirmed?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { confirmed } = await searchParams;
  const initialNotice = confirmed === "1"
    ? "Your email is confirmed. Sign in to continue."
    : "";
  const initialError = confirmed === "0"
    ? "We could not confirm that email link. Request a new registration email or contact the site administrator."
    : "";

  return <AuthForm mode="login" action={signInWorker} initialNotice={initialNotice} initialError={initialError} />;
}
