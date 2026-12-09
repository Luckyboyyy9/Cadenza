import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/db/server";
import { resolveSafeRedirect } from "@/lib/auth/security";

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  "magiclink",
  "email",
  "signup",
  "recovery",
  "email_change",
]);

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const nextPath = resolveSafeRedirect(searchParams.get("next"));

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(new URL(nextPath, origin));
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  } else if (
    tokenHash &&
    typeParam &&
    VALID_OTP_TYPES.has(typeParam as EmailOtpType)
  ) {
    const { error } = await supabase.auth.verifyOtp({
      type: typeParam as EmailOtpType,
      token_hash: tokenHash,
    });
    if (!error) {
      const response = NextResponse.redirect(new URL(nextPath, origin));
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }

  const errorRedirect = new URL("/login", origin);
  errorRedirect.searchParams.set("error", "auth_callback_failed");
  if (nextPath !== "/today") {
    errorRedirect.searchParams.set("redirect", nextPath);
  }
  const response = NextResponse.redirect(errorRedirect);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
