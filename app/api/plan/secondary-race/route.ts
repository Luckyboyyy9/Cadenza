import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/db/server";
import {
  secondaryRaceSchema,
  validateSecondaryRaceSchedule,
} from "@/lib/training/onboarding-schema";
import { resyncActivePlanWithNextGoal } from "@/services/plan-resync.service";
import { fetchPlanValidationContext } from "@/services/plan-view.service";
import type { SecondaryRaceInput } from "@/types/training";

const createSecondaryRacePayloadSchema = secondaryRaceSchema
  .omit({ id: true })
  .extend({
    id: z.string().min(1).optional(),
  });

/**
 * POST /api/plan/secondary-race
 * Adds a B-Race (tune-up) or C-Race (fun run) to the active plan goal,
 * validates against FR-48b, and resyncs future unlogged sessions via shared resync service.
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

  const parsed = createSecondaryRacePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data lomba sisipan tidak valid." },
      { status: 400 },
    );
  }

  const ctx = await fetchPlanValidationContext(supabase, user.id);
  if (!ctx || !ctx.bundle.goal) {
    return NextResponse.json(
      { error: "Rencana aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  const activeGoal = ctx.bundle.goal;
  if (activeGoal.secondaryRaces.length >= 3) {
    return NextResponse.json(
      { error: "Maksimal 3 lomba sisipan dalam satu siklus rencana." },
      { status: 400 },
    );
  }

  const newRace: SecondaryRaceInput = {
    id: parsed.data.id ?? crypto.randomUUID(),
    name: parsed.data.name,
    date: parsed.data.date,
    distanceM: parsed.data.distanceM,
    surface: parsed.data.surface,
    elevationGainM: parsed.data.elevationGainM,
    maxAltitudeM: parsed.data.maxAltitudeM,
    priority: parsed.data.priority,
  };

  const scheduleErr = validateSecondaryRaceSchedule({
    candidate: newRace,
    mainDistanceM: activeGoal.distanceM,
    mainRaceDate: activeGoal.raceDate ?? undefined,
    blockMaxDateIso: activeGoal.raceDate ? undefined : ctx.bundle.plan.endDate,
    otherRaces: activeGoal.secondaryRaces,
    todayIso: ctx.bundle.todayIso,
  });
  if (scheduleErr) {
    return NextResponse.json({ error: scheduleErr }, { status: 400 });
  }

  const nextSecondaryRaces = [...activeGoal.secondaryRaces, newRace].sort(
    (a, b) => a.date.localeCompare(b.date),
  );

  const res = await resyncActivePlanWithNextGoal({
    supabase,
    userId: user.id,
    existingCtx: ctx,
    checkFeasibility: false,
    nextGoal: {
      distanceM: activeGoal.distanceM,
      raceDate: activeGoal.raceDate,
      targetTimeS: activeGoal.targetTimeS,
      surface: activeGoal.surface,
      eventName: activeGoal.eventName,
      elevationGainM: activeGoal.elevationGainM,
      maxAltitudeM: activeGoal.maxAltitudeM,
      secondaryRaces: nextSecondaryRaces,
    },
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return NextResponse.json({
    ok: true,
    secondaryRaces: nextSecondaryRaces,
    adjustedWeeks: res.adjustedWeeks,
  });
}

/**
 * DELETE /api/plan/secondary-race?id=<raceId>
 * Removes a secondary race and restores future unlogged sessions cleanly.
 */
export async function DELETE(req: Request) {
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

  const url = new URL(req.url);
  let raceId = url.searchParams.get("id");
  if (!raceId) {
    try {
      const body = (await req.json()) as { id?: unknown };
      if (typeof body?.id === "string") {
        raceId = body.id;
      }
    } catch {
      // No JSON body provided
    }
  }

  if (!raceId) {
    return NextResponse.json(
      { error: "ID lomba sisipan diperlukan." },
      { status: 400 },
    );
  }

  const ctx = await fetchPlanValidationContext(supabase, user.id);
  if (!ctx || !ctx.bundle.goal) {
    return NextResponse.json(
      { error: "Rencana aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  const activeGoal = ctx.bundle.goal;
  const nextSecondaryRaces = activeGoal.secondaryRaces.filter(
    (r) => r.id !== raceId,
  );
  if (nextSecondaryRaces.length === activeGoal.secondaryRaces.length) {
    return NextResponse.json(
      { error: "Lomba sisipan tidak ditemukan." },
      { status: 404 },
    );
  }

  const res = await resyncActivePlanWithNextGoal({
    supabase,
    userId: user.id,
    existingCtx: ctx,
    checkFeasibility: false,
    nextGoal: {
      distanceM: activeGoal.distanceM,
      raceDate: activeGoal.raceDate,
      targetTimeS: activeGoal.targetTimeS,
      surface: activeGoal.surface,
      eventName: activeGoal.eventName,
      elevationGainM: activeGoal.elevationGainM,
      maxAltitudeM: activeGoal.maxAltitudeM,
      secondaryRaces: nextSecondaryRaces,
    },
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }

  return NextResponse.json({
    ok: true,
    secondaryRaces: nextSecondaryRaces,
    adjustedWeeks: res.adjustedWeeks,
  });
}
