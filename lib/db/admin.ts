import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "./database.types";
import { getSupabasePublicEnv } from "./env";

const serviceRoleSchema = z
  .string()
  .min(20, "SUPABASE_SERVICE_ROLE_KEY wajib tersedia di server.");

export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error(
      "createAdminClient tidak boleh dipanggil dari lingkungan klien.",
    );
  }

  const { url } = getSupabasePublicEnv();
  const serviceKey = serviceRoleSchema.parse(
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  );

  return createClient<Database>(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
