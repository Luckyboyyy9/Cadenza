import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { disconnectFitbitIntegration } from "@/services/fitbit-sync.service";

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
    await disconnectFitbitIntegration({
      supabase,
      userId: user.id,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Gagal memutus koneksi Fitbit." },
      { status: 500 },
    );
  }
}
