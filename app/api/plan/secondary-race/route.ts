import { NextResponse } from "next/server";
import { z } from "zod";
import type { Json } from "@/lib/db/database.types";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { generatePlan, validatePlan } from "@/lib/training";
import { diffDaysIso } from "@/lib/training/date";
import { secondaryRaceSchema } from "@/lib/training/onboarding-schema";
import { fetchPlanValidationContext } from "@/services/plan-view.service";
import type { SecondaryRaceInput } from "@/types/training";

const addSecondaryRaceBodySchema = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().trim().min(2, "Nama lomba minimal 2 huruf.").max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  distanceM: z.number().int().min(1_000).max(200_000),
  priority: z.enum(["tune_up", "fun_run"]),
  surface: z.enum(["road", "trail"]).optional(),
  elevationGainM: z.number().int().min(0).max(20_000).optional(),
});

const deleteSecondaryRaceBodySchema = z.object({
  id: z.string().min(1).max(64),
});

async function resyncFuturePlanWithSecondaryRaces({
  userId,
  nextSecondaryRaces,
}: {
  userId: string;
  nextSecondaryRaces: SecondaryRaceInput[];
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const supabase = await createClient();
  const [ctx, { data: profile }] = await Promise.all([
    fetchPlanValidationContext(supabase, userId),
    supabase
      .from("profiles")
      .select("min_run_distance_m, min_long_run_distance_m")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (!ctx || !ctx.bundle.goal) {
    return { ok: false, error: "Belum ada rencana aktif.", status: 404 };
  }

  const distanceFloors =
    profile?.min_run_distance_m != null ||
    profile?.min_long_run_distance_m != null
      ? {
          ...(typeof profile?.min_run_distance_m === "number"
            ? { minRunDistanceM: profile.min_run_distance_m }
            : {}),
          ...(typeof profile?.min_long_run_distance_m === "number"
            ? { minLongRunDistanceM: profile.min_long_run_distance_m }
            : {}),
        }
      : undefined;

  const updatedInput = {
    ...ctx.input,
    goal: {
      ...ctx.input.goal,
      secondaryRaces: nextSecondaryRaces,
    },
    fitness: {
      ...ctx.input.fitness,
      hrMax: ctx.bundle.userHr?.hrMax ?? undefined,
      hrRest: ctx.bundle.userHr?.hrRest ?? undefined,
      customHrZones: ctx.bundle.userHr?.hrZones,
      hrZonesSource: ctx.bundle.userHr?.hrZonesSource,
    },
    prefs: {
      ...ctx.input.prefs,
      ...(distanceFloors ?? {}),
    },
    blockWeeks: ctx.bundle.weeks.length,
  };

  const regenerated = generatePlan(updatedInput);
  const validation = validatePlan(regenerated, updatedInput);
  if (!validation.valid) {
    return {
      ok: false,
      error:
        validation.violations[0]?.message ??
        "Jadwal baru melanggar aturan keselamatan beban latihan.",
      status: 422,
    };
  }

  const { error: goalErr } = await supabase
    .from("goals")
    .update({
      secondary_races: nextSecondaryRaces as unknown as NonNullable<Json>,
    })
    .eq("id", ctx.bundle.goal.id)
    .eq("user_id", userId);

  if (goalErr) {
    return {
      ok: false,
      error: "Gagal memperbarui daftar lomba sisipan.",
      status: 500,
    };
  }

  const todayIso = ctx.bundle.todayIso;
  const loggedSessionIds = new Set(ctx.bundle.logs.map((l) => l.sessionId));

  for (const genWeek of regenerated.weeks) {
    const dbWeek = ctx.bundle.weeks.find(
      (w) => w.weekIndex === genWeek.weekIndex,
    );
    if (!dbWeek) continue;

    const existingWeekSessions = ctx.bundle.sessions.filter(
      (s) => s.planWeekId === dbWeek.id,
    );
    const hasFutureOrActive = existingWeekSessions.some(
      (s) => s.date >= todayIso,
    );
    const weekStartIso = genWeek.startDate;
    const weekHasAnyFromToday =
      weekStartIso >= todayIso ||
      hasFutureOrActive ||
      genWeek.sessions.some((s) => s.date >= todayIso);

    if (!weekHasAnyFromToday) continue;

    const protectedDates = new Set<string>();
    const deletableIds: string[] = [];

    for (const s of existingWeekSessions) {
      if (
        s.date < todayIso ||
        s.status === "completed" ||
        loggedSessionIds.has(s.id)
      ) {
        protectedDates.add(s.date);
      } else {
        deletableIds.push(s.id);
      }
    }

    if (deletableIds.length > 0) {
      const { error: delErr } = await supabase
        .from("sessions")
        .delete()
        .in("id", deletableIds)
        .eq("user_id", userId);

      if (delErr) {
        return {
          ok: false,
          error: "Gagal membersihkan sesi masa depan yang belum dijalani.",
          status: 500,
        };
      }
    }

    const sessionsToInsert = genWeek.sessions
      .filter((s) => s.date >= todayIso && !protectedDates.has(s.date))
      .map((s) => ({
        plan_week_id: dbWeek.id,
        user_id: userId,
        date: s.date,
        type: s.type,
        title: s.title,
        purpose: s.purpose,
        planned_distance_m: s.plannedDistanceM,
        planned_duration_s: s.plannedDurationS,
        structure: s.structure as unknown as NonNullable<Json>,
        target_pace_low_s: s.targetPaceLowS,
        target_pace_high_s: s.targetPaceHighS,
        target_rpe: s.targetRpe,
        status: s.status,
      }));

    if (sessionsToInsert.length > 0) {
      const { error: insErr } = await supabase
        .from("sessions")
        .insert(sessionsToInsert);

      if (insErr) {
        return {
          ok: false,
          error: "Gagal menyimpan jadwal sesi lomba sisipan.",
          status: 500,
        };
      }
    }

    await supabase
      .from("plan_weeks")
      .update({
        target_km: genWeek.targetKm,
        is_cutback: genWeek.isCutback,
      })
      .eq("id", dbWeek.id)
      .eq("user_id", userId);
  }

  return { ok: true };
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
      { error: "Format data lomba tidak valid." },
      { status: 400 },
    );
  }

  const parsed = addSecondaryRaceBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data lomba sisipan tidak valid.",
      },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const ctx = await fetchPlanValidationContext(supabase, user.id);
  if (!ctx || !ctx.bundle.goal) {
    return NextResponse.json(
      { error: "Buat rencana aktif terlebih dahulu sebelum menambah lomba." },
      { status: 404 },
    );
  }

  const existing = ctx.bundle.goal.secondaryRaces ?? [];
  if (existing.length >= 3) {
    return NextResponse.json(
      {
        error:
          "Maksimal 3 lomba sisipan dalam satu blok agar pemulihan tetap terjaga.",
      },
      { status: 400 },
    );
  }

  const candidateDate = parsed.data.date;
  if (diffDaysIso(ctx.bundle.todayIso, candidateDate) < 0) {
    return NextResponse.json(
      { error: "Tanggal lomba sisipan tidak boleh di masa lalu." },
      { status: 400 },
    );
  }
  if (
    candidateDate < ctx.bundle.plan.startDate ||
    candidateDate > ctx.bundle.plan.endDate
  ) {
    return NextResponse.json(
      {
        error: `Tanggal lomba harus di dalam rentang rencana (${ctx.bundle.plan.startDate} – ${ctx.bundle.plan.endDate}).`,
      },
      { status: 400 },
    );
  }
  if (
    ctx.bundle.goal.raceDate &&
    diffDaysIso(candidateDate, ctx.bundle.goal.raceDate) < 5
  ) {
    return NextResponse.json(
      {
        error:
          "Lomba sisipan harus minimal 5 hari sebelum Lomba Utama agar pemulihan aman.",
      },
      { status: 400 },
    );
  }
  const clash = existing.find(
    (r) => Math.abs(diffDaysIso(r.date, candidateDate)) < 4,
  );
  if (clash) {
    return NextResponse.json(
      {
        error: `Terlalu dekat dengan lomba "${clash.name}" (${clash.date}). Beri jarak minimal 4 hari.`,
      },
      { status: 400 },
    );
  }

  const nextRace: SecondaryRaceInput = {
    id:
      parsed.data.id ??
      `race-${candidateDate}-${Math.random().toString(36).slice(2, 7)}`,
    name: parsed.data.name,
    date: candidateDate,
    distanceM: parsed.data.distanceM,
    priority: parsed.data.priority,
    surface: parsed.data.surface ?? ctx.bundle.goal.surface,
    elevationGainM: parsed.data.elevationGainM,
  };

  const validatedItem = secondaryRaceSchema.safeParse(nextRace);
  if (!validatedItem.success) {
    return NextResponse.json(
      { error: "Parameter lomba sisipan tidak valid." },
      { status: 400 },
    );
  }

  const nextSecondaryRaces = [...existing, validatedItem.data].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  const res = await resyncFuturePlanWithSecondaryRaces({
    userId: user.id,
    nextSecondaryRaces,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return NextResponse.json({
    ok: true,
    secondaryRaces: nextSecondaryRaces,
    message:
      parsed.data.priority === "tune_up"
        ? `Lomba Uji Coba "${parsed.data.name}" ditambahkan. Minggu lomba otomatis diringankan untuk kesegaran kaki.`
        : `Lomba Santai "${parsed.data.name}" dijadwalkan di akhir pekan.`,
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = deleteSecondaryRaceBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "ID lomba sisipan tidak ditemukan." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const ctx = await fetchPlanValidationContext(supabase, user.id);
  if (!ctx || !ctx.bundle.goal) {
    return NextResponse.json(
      { error: "Belum ada rencana aktif." },
      { status: 404 },
    );
  }

  const existing = ctx.bundle.goal.secondaryRaces ?? [];
  const nextSecondaryRaces = existing.filter((r) => r.id !== parsed.data.id);

  if (nextSecondaryRaces.length === existing.length) {
    return NextResponse.json(
      { error: "Lomba sisipan tidak ditemukan." },
      { status: 404 },
    );
  }

  const res = await resyncFuturePlanWithSecondaryRaces({
    userId: user.id,
    nextSecondaryRaces,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return NextResponse.json({
    ok: true,
    secondaryRaces: nextSecondaryRaces,
    message: "Lomba sisipan dihapus dan jadwal minggu terkait dipulihkan.",
  });
}
