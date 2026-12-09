import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { activateRecoveryPause } from "@/services/session-mutation.service";

const recoverySchema = z.object({
  days: z.union([z.literal(3), z.literal(5), z.literal(7)]),
  reason: z.enum(["sick", "injured"]),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi Anda berakhir. Silakan masuk kembali." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = recoverySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pilih durasi jeda (3, 5, atau 7 hari) dan alasan kondisi." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("user_id", user.id)
    .maybeSingle();

  const todayIso = getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");

  try {
    const result = await activateRecoveryPause({
      supabase,
      userId: user.id,
      days: parsed.data.days,
      reason: parsed.data.reason,
      todayIso,
    });

    return NextResponse.json({
      ok: true,
      pausedCount: result.pausedCount,
      resumeDateIso: result.resumeDateIso,
      message: `${result.reasonLabel}: ${result.pausedCount} sesi terjeda aman hingga ${result.resumeDateIso}. Fokus istirahat dan pulih penuh.`,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menjeda jadwal untuk pemulihan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
