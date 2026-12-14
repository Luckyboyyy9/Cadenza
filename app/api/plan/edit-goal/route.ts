import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/db/server";
import { addDaysIso, diffDaysIso } from "@/lib/training/date";
import { validateSecondaryRaceSchedule } from "@/lib/training/onboarding-schema";
import { promoteRaceToMainGoal } from "@/lib/training/plan-edit";
import { resyncActivePlanWithNextGoal } from "@/services/plan-resync.service";
import { fetchPlanValidationContext } from "@/services/plan-view.service";
import type { SecondaryRaceInput } from "@/types/training";

const updateGoalSchema = z.object({
  mode: z.literal("update_goal"),
  distanceM: z.number().int().min(3_000).max(170_000),
  hasRaceDate: z.boolean(),
  raceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  blockWeeks: z.number().int().min(4).max(24).optional(),
  hasTargetTime: z.boolean().optional().default(false),
  targetTimeS: z.number().int().min(180).max(86_400).nullable().optional(),
  surface: z.enum(["road", "trail"]),
  eventName: z.string().trim().max(120).nullable().optional(),
  elevationGainM: z.number().int().min(0).max(20_000).nullable().optional(),
  maxAltitudeM: z.number().int().min(0).max(6_000).nullable().optional(),
  autoCleanIncompatibleSecondary: z.boolean().optional().default(true),
});

const promoteRaceSchema = z.object({
  mode: z.literal("promote_secondary_race"),
  secondaryRaceId: z.string().min(1).optional(),
  newMainRace: z
    .object({
      name: z.string().trim().min(2).max(120),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      distanceM: z.number().int().min(3_000).max(170_000),
      surface: z.enum(["road", "trail"]),
      elevationGainM: z.number().int().min(0).max(20_000).optional(),
      maxAltitudeM: z.number().int().min(0).max(6_000).optional(),
      targetTimeS: z.number().int().min(180).max(86_400).optional(),
    })
    .optional(),
  demotePreviousTo: z
    .enum(["tune_up", "fun_run", "drop"])
    .optional()
    .default("tune_up"),
});

const editGoalPayloadSchema = z.discriminatedUnion("mode", [
  updateGoalSchema,
  promoteRaceSchema,
]);

/**
 * POST /api/plan/edit-goal
 * Edits active plan target (e.g., switches training block <-> race version,
 * changes race date/event/surface/elevation/target time) OR promotes a secondary
 * race / newly purchased race ticket to Main A-Race without discarding past logs.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Autentikasi diperlukan." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Format JSON tidak valid." },
      { status: 400 },
    );
  }

  const parsed = editGoalPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Data perubahan target lomba tidak lengkap atau tidak valid.",
        issues: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const ctx = await fetchPlanValidationContext(supabase, user.id);
  if (!ctx || !ctx.bundle.goal) {
    return NextResponse.json(
      { error: "Tidak ada rencana aktif untuk diperbarui." },
      { status: 404 },
    );
  }

  const { bundle } = ctx;
  const activeGoal = bundle.goal!;
  const todayIso = bundle.todayIso;

  if (parsed.data.mode === "promote_secondary_race") {
    const payload = parsed.data;
    let candidate = payload.newMainRace;
    const existingId = payload.secondaryRaceId;

    if (existingId && !candidate) {
      const found = activeGoal.secondaryRaces.find((r) => r.id === existingId);
      if (!found) {
        return NextResponse.json(
          { error: "Lomba sisipan tidak ditemukan." },
          { status: 404 },
        );
      }
      candidate = {
        name: found.name,
        date: found.date,
        distanceM: found.distanceM,
        surface: found.surface,
        elevationGainM: found.elevationGainM,
        maxAltitudeM: found.maxAltitudeM,
      };
    }

    if (!candidate) {
      return NextResponse.json(
        { error: "Pilih lomba sisipan atau isi detail Lomba Utama baru." },
        { status: 400 },
      );
    }

    const promo = promoteRaceToMainGoal({
      currentGoal: activeGoal,
      todayIso,
      candidate,
      existingSecondaryRaceId: existingId,
      demotePreviousTo: payload.demotePreviousTo,
      makeNewId: () => crypto.randomUUID(),
    });

    if (!promo.ok) {
      return NextResponse.json({ error: promo.error }, { status: 400 });
    }

    const resynced = await resyncActivePlanWithNextGoal({
      supabase,
      userId: user.id,
      existingCtx: ctx,
      checkFeasibility: true,
      nextGoal: {
        distanceM: promo.nextGoal.distanceM,
        raceDate: promo.nextGoal.raceDate,
        targetTimeS: promo.nextGoal.targetTimeS ?? null,
        surface: promo.nextGoal.surface,
        eventName: promo.nextGoal.eventName,
        elevationGainM: promo.nextGoal.elevationGainM ?? null,
        maxAltitudeM: promo.nextGoal.maxAltitudeM ?? null,
        secondaryRaces: promo.nextGoal.secondaryRaces,
      },
    });

    if (!resynced.ok) {
      return NextResponse.json(
        { error: resynced.error },
        { status: resynced.status },
      );
    }

    return NextResponse.json({
      ok: true,
      goal: resynced.goal,
      endDate: resynced.endDate,
      totalWeeks: resynced.totalWeeks,
      adjustedWeeks: resynced.adjustedWeeks,
      demotedPreviousRace: promo.demotedPreviousRace,
      demotionSkippedReason: promo.demotionSkippedReason,
      droppedIncompatibleSecondaryCount:
        promo.droppedIncompatibleSecondaryRaces.length,
    });
  }

  // mode === "update_goal"
  const data = parsed.data;
  const minRaceDate = addDaysIso(todayIso, 14);

  if (data.hasRaceDate) {
    if (!data.raceDate || data.raceDate < minRaceDate) {
      return NextResponse.json(
        {
          error: `Tanggal Lomba Utama minimal 14 hari dari hari ini (${minRaceDate}) agar rencana menyertakan minggu persiapan & pengurangan beban yang aman.`,
        },
        { status: 400 },
      );
    }
  }

  const nextSecondaryRaces: SecondaryRaceInput[] = [];
  let droppedIncompatibleCount = 0;

  if (data.hasRaceDate && data.raceDate) {
    for (const sr of activeGoal.secondaryRaces) {
      const err = validateSecondaryRaceSchedule({
        candidate: sr,
        mainDistanceM: data.distanceM,
        mainRaceDate: data.raceDate,
        todayIso,
        otherRaces: nextSecondaryRaces,
      });

      if (!err && nextSecondaryRaces.length < 3) {
        nextSecondaryRaces.push(sr);
      } else {
        if (!data.autoCleanIncompatibleSecondary) {
          return NextResponse.json(
            {
              error:
                err ??
                `Lomba sisipan "${sr.name}" tidak lagi cocok dengan Lomba Utama baru.`,
            },
            { status: 400 },
          );
        }
        droppedIncompatibleCount += 1;
      }
    }
  } else {
    const requestedBlockWeeks =
      data.blockWeeks ?? Math.max(8, Math.min(16, bundle.weeks.length || 12));
    const blockEndIso = addDaysIso(
      bundle.plan.startDate,
      requestedBlockWeeks * 7 - 1,
    );
    if (blockEndIso < addDaysIso(todayIso, 6)) {
      const minTotalWeeks = Math.ceil(
        (diffDaysIso(todayIso, bundle.plan.startDate) + 7) / 7,
      );
      return NextResponse.json(
        {
          error: `Durasi blok minimal ${minTotalWeeks} minggu agar mencakup sisa minggu latihan mulai hari ini.`,
        },
        { status: 400 },
      );
    }

    for (const sr of activeGoal.secondaryRaces) {
      const err = validateSecondaryRaceSchedule({
        candidate: sr,
        mainDistanceM: data.distanceM,
        blockMaxDateIso: blockEndIso,
        todayIso,
        otherRaces: nextSecondaryRaces,
      });
      if (!err && nextSecondaryRaces.length < 3) {
        nextSecondaryRaces.push(sr);
      } else {
        if (!data.autoCleanIncompatibleSecondary) {
          return NextResponse.json(
            {
              error:
                err ??
                `Lomba sisipan "${sr.name}" berada di luar rentang blok latihan baru.`,
            },
            { status: 400 },
          );
        }
        droppedIncompatibleCount += 1;
      }
    }
  }

  const nextTargetTimeS =
    data.hasTargetTime &&
    data.surface === "road" &&
    data.distanceM <= 42_200 &&
    data.targetTimeS
      ? data.targetTimeS
      : null;

  const trimmedEventName = data.eventName?.trim() || null;

  const resynced = await resyncActivePlanWithNextGoal({
    supabase,
    userId: user.id,
    existingCtx: ctx,
    checkFeasibility: true,
    nextGoal: {
      distanceM: data.distanceM,
      raceDate: data.hasRaceDate ? (data.raceDate ?? null) : null,
      targetTimeS: nextTargetTimeS,
      surface: data.surface,
      eventName: trimmedEventName,
      elevationGainM:
        data.surface === "trail" ? (data.elevationGainM ?? 1_200) : null,
      maxAltitudeM:
        data.surface === "trail" ? (data.maxAltitudeM ?? null) : null,
      secondaryRaces: nextSecondaryRaces,
      blockWeeks: data.hasRaceDate
        ? undefined
        : (data.blockWeeks ??
          Math.max(8, Math.min(16, bundle.weeks.length || 12))),
    },
  });

  if (!resynced.ok) {
    return NextResponse.json(
      { error: resynced.error },
      { status: resynced.status },
    );
  }

  return NextResponse.json({
    ok: true,
    goal: resynced.goal,
    endDate: resynced.endDate,
    totalWeeks: resynced.totalWeeks,
    adjustedWeeks: resynced.adjustedWeeks,
    droppedIncompatibleSecondaryCount: droppedIncompatibleCount,
  });
}
