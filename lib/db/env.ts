import { z } from "zod";

const supabasePublicEnvSchema = z.object({
  url: z.string().url("NEXT_PUBLIC_SUPABASE_URL harus berupa URL valid"),
  anonKey: z
    .string()
    .min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY atau PUBLISHABLE_KEY wajib diisi"),
});

export function getSupabasePublicEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    "";

  return supabasePublicEnvSchema.parse({ url, anonKey });
}
