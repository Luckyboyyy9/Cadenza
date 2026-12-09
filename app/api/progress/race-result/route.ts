import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { calculateVdot } from "@/lib/training/zones";

const raceResultSchema = z.object({
  distanceM: z.number().int().min(3_000).max(50_000),
  timeS: z.number().int().min(360).max(36_000),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login Anda berakhir." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format hasil lomba tidak valid." },
      { status: 400 },
    );
  }

  const parsed = raceResultSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Masukkan jarak (3–50 km) dan waktu finis yang valid." },
      { status: 400 },
    );
  }

  const vdot = calculateVdot(parsed.data.distanceM, parsed.data.timeS);
  const supabase = await createClient();

  // Preserve user's weekly volume, longest run, and custom smartwatch HR zones cleanly
  const { data: latest } = await supabase
    .from("fitness_snapshots")
    .select(
      "weekly_km_4w, longest_run_m, hr_max, hr_rest, hr_zones, hr_zones_source",
    )
    .eq("user_id", user.id)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error: insertErr } = await supabase.from("fitness_snapshots").insert({
    user_id: user.id,
    weekly_km_4w: latest?.weekly_km_4w ?? 0,
    longest_run_m: Math.max(latest?.longest_run_m ?? 0, parsed.data.distanceM),
    recent_race_distance_m: parsed.data.distanceM,
    recent_race_time_s: parsed.data.timeS,
    vdot: Math.round(vdot * 100) / 100,
    hr_max: latest?.hr_max ?? null,
    hr_rest: latest?.hr_rest ?? null,
    hr_zones: latest?.hr_zones ?? null,
    hr_zones_source: latest?.hr_zones_source ?? "estimated",
  });

  if (insertErr) {
    return NextResponse.json(
      { error: "Gagal memperbarui hasil lomba dan prediksi." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    vdot: Math.round(vdot * 10) / 10,
    message:
      "Hasil lomba disimpan. Kapasitas Aerobik dan perkiraan waktu finis telah diperbarui.",
  });
}
