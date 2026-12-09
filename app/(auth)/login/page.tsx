import { LoginForm } from "@/components/auth/login-form";
import {
  friendlyAuthErrorMessage,
  resolveSafeRedirect,
} from "@/lib/auth/security";

interface LoginPageProps {
  searchParams: Promise<{
    redirect?: string;
    error?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const safeRedirect = resolveSafeRedirect(params.redirect);
  const initialError = params.error
    ? friendlyAuthErrorMessage(new Error("otp_expired"))
    : undefined;

  return (
    <LoginForm initialRedirect={safeRedirect} initialError={initialError} />
  );
}
