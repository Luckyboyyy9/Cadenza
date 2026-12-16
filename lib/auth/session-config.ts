/**
 * Session persistence policy for Cadenza.
 * Keeps users signed in for 7 days (1 week) using first-party HTTP cookies
 * so desktop browsers and iOS/Android PWAs do not require frequent re-login.
 */
export const SESSION_DURATION_DAYS = 7;
export const SESSION_MAX_AGE_SECONDS = SESSION_DURATION_DAYS * 24 * 60 * 60;

export interface SessionCookieOptions {
  path: string;
  sameSite: "lax";
  maxAge: number;
  secure: boolean;
}

export function getSessionCookieOptions(
  isProduction = process.env.NODE_ENV === "production",
): SessionCookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isProduction,
  };
}

/**
 * Applies the 7-day session cookie policy to Supabase SSR cookie writes,
 * while preserving `maxAge: 0` (cookie deletion) on sign-out.
 */
export function withSessionCookieOptions<
  T extends {
    maxAge?: number;
    path?: string;
    sameSite?: boolean | "lax" | "strict" | "none";
    secure?: boolean;
    httpOnly?: boolean;
  },
>(
  options?: T,
  isProduction = process.env.NODE_ENV === "production",
): T & SessionCookieOptions {
  const base = getSessionCookieOptions(isProduction);
  const isClearingCookie = options?.maxAge === 0;

  return {
    ...options,
    path: options?.path ?? base.path,
    sameSite: (options?.sameSite as "lax" | undefined) ?? base.sameSite,
    secure: options?.secure ?? base.secure,
    maxAge: isClearingCookie ? 0 : base.maxAge,
  } as T & SessionCookieOptions;
}

export function isSupabaseAuthCookieName(name: string): boolean {
  return name.startsWith("sb-") && name.includes("-auth-token");
}
