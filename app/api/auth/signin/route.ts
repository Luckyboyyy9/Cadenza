import { NextResponse, type NextRequest } from "next/server";
import {
  friendlyAuthErrorMessage,
  passwordSignInSchema,
} from "@/lib/auth/security";
import { createClient } from "@/lib/db/server";

/**
 * Server-side password sign-in endpoint so Supabase SSR writes session cookies
 * via first-party HTTP `Set-Cookie` headers with the 7-day maxAge policy.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const parsed = passwordSignInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Periksa kembali email dan kata sandi kamu.",
      },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return NextResponse.json(
      { error: friendlyAuthErrorMessage(error) },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );
}
