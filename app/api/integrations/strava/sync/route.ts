import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { backfillStrava8Weeks } from "@/services/strava-sync.service";

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const summary = await backfillStrava8Weeks({
      supabase,
      userId: user.id,
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menyinkronkan aktivitas Strava.",
      },
      { status: 400 },
    );
  }
}
