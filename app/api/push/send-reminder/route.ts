import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { getVapidConfig, sendWebPushToUser } from "@/lib/push/web-push";

export async function POST() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sesi login diperlukan." },
        { status: 401 },
      );
    }

    const vapid = getVapidConfig();
    if (!vapid.configured) {
      return NextResponse.json(
        { error: "Kunci VAPID Web Push belum tersedia di server." },
        { status: 503 },
      );
    }

    const supabase = await createClient();
    const result = await sendWebPushToUser({
      supabase,
      userId: user.id,
      payload: {
        title: "Pengingat Latihan Cadenza",
        body: "Notifikasi Web Push aktif! Cadenza siap mengingatkan sesi lari Anda tepat waktu.",
        url: "/today",
      },
    });

    return NextResponse.json({
      ok: true,
      sent: result.sent,
      failed: result.failed,
      pruned: result.pruned,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengirim pengingat uji.",
      },
      { status: 500 },
    );
  }
}
