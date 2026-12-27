import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { syncFitbitActivities } from "@/services/fitbit-sync.service";

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 },
    );
  }

  try {
    const supabase = await createClient();
    const summary = await syncFitbitActivities({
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
            : "Gagal menyinkronkan aktivitas Fitbit.",
      },
      { status: 400 },
    );
  }
}
