import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import {
  getSessionCookieOptions,
  withSessionCookieOptions,
} from "@/lib/auth/session-config";
import type { Database } from "./database.types";
import { getSupabasePublicEnv } from "./env";

export const createClient = cache(async () => {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabasePublicEnv();

  return createServerClient<Database>(url, anonKey, {
    cookieOptions: getSessionCookieOptions(),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, withSessionCookieOptions(options)),
          );
        } catch {
          // Called from a Server Component where mutating cookies is not allowed;
          // proxy.ts handles refreshing session cookies on every request.
        }
      },
    },
  });
});

export const getAuthenticatedUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return null;
  }
  return data.user;
});
