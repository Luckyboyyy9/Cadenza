import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { getSupabasePublicEnv } from "./env";
import { resolveSafeRedirect } from "@/lib/auth/security";

const PROTECTED_PREFIXES = [
  "/today",
  "/plan",
  "/progress",
  "/profile",
  "/onboarding",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { url, anonKey } = getSupabasePublicEnv();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        }
      },
    },
  });

  // Verify session authoritatively with Supabase Auth so proxy matches
  // getAuthenticatedUser() in Server Components and never causes a /login <-> /today 307 loop.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;

  if (!user && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    const intended = `${pathname}${request.nextUrl.search}`;
    loginUrl.search = `?redirect=${encodeURIComponent(resolveSafeRedirect(intended))}`;
    const redirectResponse = NextResponse.redirect(loginUrl);
    redirectResponse.headers.set("Cache-Control", "private, no-store");
    return redirectResponse;
  }

  if (user && pathname === "/login") {
    const target = resolveSafeRedirect(
      request.nextUrl.searchParams.get("redirect"),
    );
    const appUrl = request.nextUrl.clone();
    appUrl.pathname = target;
    appUrl.search = "";
    const redirectResponse = NextResponse.redirect(appUrl);
    redirectResponse.headers.set("Cache-Control", "private, no-store");
    return redirectResponse;
  }

  if (isProtectedPath(pathname) || pathname.startsWith("/auth")) {
    supabaseResponse.headers.set("Cache-Control", "private, no-store");
  }

  return supabaseResponse;
}
