import { NextResponse } from "next/server";
import { z } from "zod";
import type { Json } from "@/lib/db/database.types";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { calculateVdot } from "@/lib/training/zones";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";

const raceResultSchema = z.object({
  distanceM: z.number().int().min(3_000).max(200_000),
  timeS: z.number().int().min(360).max(172_800),
  raceName: z.string().trim().max(120).optional().nullable(),
  raceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  surface: z.enum(["road", "trail"]).optional().default("road"),
  elevationGainM: z.number().int().min(0).max(15_000).optional().nullable(),
  avgHr: z.number().int().min(45).max(220).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

const tagActivitySchema = z.object({
  activityId: z.string().uuid(),
  isRace: z.boolean(),
  raceName: z.string().trim().max(120).optional().nullable(),
  surface: z.enum(["road", "trail"]).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

function mergeActivityRaw(
  raw: Json,
  patch: Record<string, Json | undefined>,
): { [key: string]: Json | undefined } {
  const base =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? ({ ...(raw as Record<string, Json | undefined>) } as Record<
          string,
          Json | undefined
        >)
      : {};
  return { ...base, ...patch };
}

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
      { error: "Masukkan jarak (3–200 km) dan waktu finis yang valid." },
      { status: 400 },
    );
  }

  const {
    distanceM,
    timeS,
    raceName,
    raceDate,
    surface,
    elevationGainM,
    avgHr,
    notes,
  } = parsed.data;
  const supabase = await createClient();

  const [{ data: latest }, { data: profile }] = await Promise.all([
    supabase
      .from("fitness_snapshots")
      .select(
        "weekly_km_4w, longest_run_m, hr_max, hr_rest, hr_zones, hr_zones_source",
      )
      .eq("user_id", user.id)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("timezone")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const effectiveDateIso =
    raceDate && raceDate.length === 10
      ? raceDate
      : getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");

  const { error: actErr } = await supabase.from("activities").insert({
    user_id: user.id,
    provider: "manual",
    external_id: `manual-race-${crypto.randomUUID()}`,
    started_at: `${effectiveDateIso}T06:00:00Z`,
    distance_m: distanceM,
    moving_time_s: timeS,
    avg_hr: avgHr ?? null,
    elevation_m:
      typeof elevationGainM === "number" && elevationGainM > 0
        ? elevationGainM
        : null,
    raw: {
      is_race: true,
      is_race_result: true,
      race_name: raceName?.trim() || null,
      surface,
      notes: notes?.trim() || null,
    },
  });

  if (actErr) {
    return NextResponse.json(
      { error: "Gagal menyimpan catatan lomba." },
      { status: 500 },
    );
  }

  // FR-40/FR-49b: Update VDOT & Road predictions ONLY for Road <= 42.2 km
  let updatedVdot: number | null = null;
  if (surface === "road" && distanceM <= 42_200) {
    const vdot = calculateVdot(distanceM, timeS);
    updatedVdot = Math.round(vdot * 10) / 10;

    const { error: snapErr } = await supabase.from("fitness_snapshots").insert({
      user_id: user.id,
      weekly_km_4w: latest?.weekly_km_4w ?? 0,
      longest_run_m: Math.max(latest?.longest_run_m ?? 0, distanceM),
      recent_race_distance_m: distanceM,
      recent_race_time_s: timeS,
      vdot: Math.round(vdot * 100) / 100,
      hr_max: latest?.hr_max ?? null,
      hr_rest: latest?.hr_rest ?? null,
      hr_zones: latest?.hr_zones ?? null,
      hr_zones_source: latest?.hr_zones_source ?? "estimated",
    });

    if (snapErr) {
      return NextResponse.json(
        { error: "Gagal memperbarui hasil lomba dan prediksi." },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({
    ok: true,
    vdot: updatedVdot,
    message: updatedVdot
      ? "Hasil lomba disimpan ke Rekap Lomba. Kapasitas Aerobik dan perkiraan waktu finis diperbarui."
      : "Hasil lomba disimpan ke Rekap Lomba.",
  });
}

export async function PATCH(request: Request) {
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
      { error: "Format pembaruan lomba tidak valid." },
      { status: 400 },
    );
  }

  const parsed = tagActivitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data aktivitas tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: act } = await supabase
    .from("activities")
    .select("id, raw")
    .eq("id", parsed.data.activityId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!act) {
    return NextResponse.json(
      { error: "Aktivitas tidak ditemukan." },
      { status: 404 },
    );
  }

  const nextRaw = mergeActivityRaw(act.raw, {
    is_race: parsed.data.isRace,
    is_race_result: parsed.data.isRace,
    ...(parsed.data.raceName !== undefined
      ? { race_name: parsed.data.raceName?.trim() || null }
      : {}),
    ...(parsed.data.surface !== undefined
      ? { surface: parsed.data.surface }
      : {}),
    ...(parsed.data.notes !== undefined
      ? { notes: parsed.data.notes?.trim() || null }
      : {}),
  });

  const { error: updErr } = await supabase
    .from("activities")
    .update({ raw: nextRaw })
    .eq("id", act.id)
    .eq("user_id", user.id);

  if (updErr) {
    return NextResponse.json(
      { error: "Gagal memperbarui status lomba." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    message: parsed.data.isRace
      ? "Aktivitas ditambahkan ke Rekap Lomba."
      : "Aktivitas dilepas dari daftar Rekap Lomba.",
  });
}

export async function DELETE(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login Anda berakhir." },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const activityId = url.searchParams.get("activityId");
  const uuidParsed = z.string().uuid().safeParse(activityId);
  if (!uuidParsed.success) {
    return NextResponse.json(
      { error: "ID aktivitas tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: act } = await supabase
    .from("activities")
    .select("id, provider, raw")
    .eq("id", uuidParsed.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!act) {
    return NextResponse.json(
      { error: "Catatan lomba tidak ditemukan." },
      { status: 404 },
    );
  }

  if (act.provider === "manual") {
    const { error: delErr } = await supabase
      .from("activities")
      .delete()
      .eq("id", act.id)
      .eq("user_id", user.id);
    if (delErr) {
      return NextResponse.json(
        { error: "Gagal menghapus catatan lomba manual." },
        { status: 500 },
      );
    }
    return NextResponse.json({
      ok: true,
      message: "Catatan lomba manual dihapus.",
    });
  }

  // Never delete smartwatch activities; untag as race instead
  const nextRaw = mergeActivityRaw(act.raw, {
    is_race: false,
    is_race_result: false,
  });
  const { error: updErr } = await supabase
    .from("activities")
    .update({ raw: nextRaw })
    .eq("id", act.id)
    .eq("user_id", user.id);

  if (updErr) {
    return NextResponse.json(
      { error: "Gagal melepas tanda lomba." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Tanda lomba dilepas; data aktivitas jam tangan tetap tersimpan.",
  });
}
