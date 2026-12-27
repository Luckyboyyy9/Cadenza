import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/lib/db/database.types";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { addDaysIso, formatTimestampDateInTimezone } from "@/lib/training/date";
import { findMatchingWatchActivityForRace } from "@/lib/training/progress-v5";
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

const patchRaceSchema = z.object({
  activityId: z.string().uuid(),
  isRace: z.boolean().optional().default(true),
  raceName: z.string().trim().max(120).optional().nullable(),
  surface: z.enum(["road", "trail"]).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  raceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  distanceM: z.number().int().min(3_000).max(200_000).optional(),
  timeS: z.number().int().min(360).max(172_800).optional(),
  elevationGainM: z.number().int().min(0).max(15_000).optional().nullable(),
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

/**
 * FR-40 / FR-49b: Updates VDOT and Road predictions strictly for Road races <= 42.2 km
 * without overwriting custom smartwatch HR zones.
 */
async function updateVdotSnapshotFromRoadRace(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  distanceM: number;
  timeS: number;
  surface: "road" | "trail";
}): Promise<number | null> {
  if (options.surface !== "road" || options.distanceM > 42_200) {
    return null;
  }

  const { data: latest } = await options.supabase
    .from("fitness_snapshots")
    .select(
      "weekly_km_4w, longest_run_m, hr_max, hr_rest, hr_zones, hr_zones_source",
    )
    .eq("user_id", options.userId)
    .order("captured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const vdot = calculateVdot(options.distanceM, options.timeS);
  const { error: snapErr } = await options.supabase
    .from("fitness_snapshots")
    .insert({
      user_id: options.userId,
      weekly_km_4w: latest?.weekly_km_4w ?? 0,
      longest_run_m: Math.max(latest?.longest_run_m ?? 0, options.distanceM),
      recent_race_distance_m: options.distanceM,
      recent_race_time_s: options.timeS,
      vdot: Math.round(vdot * 100) / 100,
      hr_max: latest?.hr_max ?? null,
      hr_rest: latest?.hr_rest ?? null,
      hr_zones: latest?.hr_zones ?? null,
      hr_zones_source: latest?.hr_zones_source ?? "estimated",
    });

  if (snapErr) {
    throw new Error("Gagal memperbarui hasil lomba dan prediksi.");
  }

  return Math.round(vdot * 10) / 10;
}

/**
 * Looks up a matching synced smartwatch activity on the same local calendar date
 * to populate missing heart rate and elevation when saving a manual race entry.
 */
async function lookupWatchTelemetryForRaceDate(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  raceDateIso: string;
  distanceM: number;
  timezone: string;
}): Promise<{ avgHr: number | null; elevationM: number | null }> {
  const fromIso = `${addDaysIso(options.raceDateIso, -1)}T00:00:00Z`;
  const toIso = `${addDaysIso(options.raceDateIso, 1)}T23:59:59Z`;

  const { data: candidates } = await options.supabase
    .from("activities")
    .select(
      "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m, trimp, aerobic_decoupling_pct",
    )
    .eq("user_id", options.userId)
    .neq("provider", "manual")
    .gte("started_at", fromIso)
    .lte("started_at", toIso);

  if (!candidates || candidates.length === 0) {
    return { avgHr: null, elevationM: null };
  }

  const matched = findMatchingWatchActivityForRace({
    targetDateIso: options.raceDateIso,
    targetDistanceM: options.distanceM,
    timezone: options.timezone,
    candidates: candidates.map((a) => ({
      id: a.id,
      provider: a.provider,
      matchedSessionId: a.matched_session_id,
      startedAt: a.started_at,
      distanceM: a.distance_m,
      movingTimeS: a.moving_time_s,
      avgHr: a.avg_hr,
      elevationM: a.elevation_m,
      trimp: a.trimp !== null ? Number(a.trimp) : null,
      aerobicDecouplingPct:
        a.aerobic_decoupling_pct !== null
          ? Number(a.aerobic_decoupling_pct)
          : null,
    })),
  });

  if (!matched) {
    return { avgHr: null, elevationM: null };
  }

  return {
    avgHr: matched.avgHr,
    elevationM:
      typeof matched.elevationM === "number"
        ? Math.round(matched.elevationM)
        : null,
  };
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("user_id", user.id)
    .maybeSingle();

  const timezone = profile?.timezone ?? "Asia/Jakarta";
  const effectiveDateIso =
    raceDate && raceDate.length === 10
      ? raceDate
      : getTodayIsoInTimezone(timezone);

  const watchFallback =
    avgHr === null ||
    avgHr === undefined ||
    elevationGainM === null ||
    elevationGainM === undefined
      ? await lookupWatchTelemetryForRaceDate({
          supabase,
          userId: user.id,
          raceDateIso: effectiveDateIso,
          distanceM,
          timezone,
        })
      : { avgHr: null, elevationM: null };

  const resolvedAvgHr = avgHr ?? watchFallback.avgHr;
  const resolvedElevationM =
    typeof elevationGainM === "number" && elevationGainM > 0
      ? elevationGainM
      : watchFallback.elevationM;

  const { error: actErr } = await supabase.from("activities").insert({
    user_id: user.id,
    provider: "manual",
    external_id: `manual-race-${crypto.randomUUID()}`,
    started_at: `${effectiveDateIso}T06:00:00Z`,
    distance_m: distanceM,
    moving_time_s: timeS,
    avg_hr: resolvedAvgHr,
    elevation_m: resolvedElevationM,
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

  let updatedVdot: number | null = null;
  try {
    updatedVdot = await updateVdotSnapshotFromRoadRace({
      supabase,
      userId: user.id,
      distanceM,
      timeS,
      surface,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memperbarui hasil lomba dan prediksi.",
      },
      { status: 500 },
    );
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

  const parsed = patchRaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pembaruan lomba tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const [{ data: act }, { data: profile }] = await Promise.all([
    supabase
      .from("activities")
      .select(
        "id, provider, distance_m, moving_time_s, started_at, avg_hr, elevation_m, raw",
      )
      .eq("id", parsed.data.activityId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("timezone")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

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

  const isManual = act.provider === "manual";
  const nextDistanceM =
    isManual && parsed.data.distanceM !== undefined
      ? parsed.data.distanceM
      : act.distance_m;
  const nextTimeS =
    isManual && parsed.data.timeS !== undefined
      ? parsed.data.timeS
      : act.moving_time_s;

  const updateFields: Database["public"]["Tables"]["activities"]["Update"] = {
    raw: nextRaw,
  };

  if (isManual) {
    const nextDateIso =
      parsed.data.raceDate && parsed.data.raceDate.length === 10
        ? parsed.data.raceDate
        : formatTimestampDateInTimezone(
            act.started_at,
            profile?.timezone ?? "Asia/Jakarta",
          );

    if (parsed.data.raceDate && parsed.data.raceDate.length === 10) {
      updateFields.started_at = `${parsed.data.raceDate}T06:00:00Z`;
    }
    if (parsed.data.distanceM !== undefined) {
      updateFields.distance_m = parsed.data.distanceM;
    }
    if (parsed.data.timeS !== undefined) {
      updateFields.moving_time_s = parsed.data.timeS;
    }
    if (parsed.data.elevationGainM !== undefined) {
      updateFields.elevation_m =
        typeof parsed.data.elevationGainM === "number" &&
        parsed.data.elevationGainM > 0
          ? parsed.data.elevationGainM
          : null;
    }

    // Refresh HR/elevation from watch recording if still missing or date/distance changed
    const dateOrDistChanged =
      parsed.data.raceDate !== undefined || parsed.data.distanceM !== undefined;
    if (act.avg_hr === null || act.elevation_m === null || dateOrDistChanged) {
      const watchFallback = await lookupWatchTelemetryForRaceDate({
        supabase,
        userId: user.id,
        raceDateIso: nextDateIso,
        distanceM: nextDistanceM,
        timezone: profile?.timezone ?? "Asia/Jakarta",
      });
      if (
        watchFallback.avgHr !== null &&
        (act.avg_hr === null || dateOrDistChanged)
      ) {
        updateFields.avg_hr = watchFallback.avgHr;
      }
      if (
        watchFallback.elevationM !== null &&
        updateFields.elevation_m === undefined &&
        (act.elevation_m === null || dateOrDistChanged)
      ) {
        updateFields.elevation_m = watchFallback.elevationM;
      }
    }
  }

  const { error: updErr } = await supabase
    .from("activities")
    .update(updateFields)
    .eq("id", act.id)
    .eq("user_id", user.id);

  if (updErr) {
    return NextResponse.json(
      { error: "Gagal memperbarui catatan lomba." },
      { status: 500 },
    );
  }

  const rawSurface =
    parsed.data.surface ??
    (nextRaw.surface === "trail" ? ("trail" as const) : ("road" as const));

  if (
    isManual &&
    parsed.data.isRace &&
    (parsed.data.distanceM !== undefined ||
      parsed.data.timeS !== undefined ||
      parsed.data.surface !== undefined)
  ) {
    try {
      await updateVdotSnapshotFromRoadRace({
        supabase,
        userId: user.id,
        distanceM: nextDistanceM,
        timeS: nextTimeS,
        surface: rawSurface,
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Gagal memperbarui prediksi lomba.",
        },
        { status: 500 },
      );
    }
  }

  const isMetadataEdit =
    parsed.data.distanceM !== undefined ||
    parsed.data.timeS !== undefined ||
    parsed.data.raceDate !== undefined ||
    parsed.data.notes !== undefined;

  return NextResponse.json({
    ok: true,
    message: !parsed.data.isRace
      ? "Aktivitas dilepas dari daftar Rekap Lomba."
      : isMetadataEdit
        ? "Perubahan detail lomba berhasil disimpan."
        : "Aktivitas ditambahkan ke Rekap Lomba.",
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
