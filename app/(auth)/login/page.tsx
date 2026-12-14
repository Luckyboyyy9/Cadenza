import { LoginForm } from "@/components/auth/login-form";
import {
  friendlyAuthErrorMessage,
  resolveSafeRedirect,
} from "@/lib/auth/security";

interface LoginPageProps {
  searchParams: Promise<{
    redirect?: string;
    error?: string;
    mode?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const safeRedirect = resolveSafeRedirect(params.redirect);
  const initialError = params.error
    ? friendlyAuthErrorMessage(new Error("otp_expired"))
    : undefined;
  const initialMode =
    params.mode === "signup"
      ? "signup"
      : params.mode === "magic"
        ? "magic"
        : params.mode === "forgot"
          ? "forgot"
          : "signin";

  return (
    <LoginForm
      initialRedirect={safeRedirect}
      initialError={initialError}
      initialMode={initialMode}
    />
  );
}
