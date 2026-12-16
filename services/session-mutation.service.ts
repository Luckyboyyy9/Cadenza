import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import { calculateSrpe } from "@/lib/training/adapt";
import { isRunningSessionType } from "@/lib/training/dashboard";
import { addDaysIso } from "@/lib/training/date";
import {
  manualLogSchema,
  validateSessionReschedule,
  validateSessionSwap,
  type ManualLogInput,
} from "@/lib/training/session-actions";
import { fetchPlanValidationContext } from "@/services/plan-view.service";

export async function completeSessionQuick(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string;
}): Promise<void> {
  const { supabase, userId, sessionId } = options;

  const { data: session, error: fetchError } = await supabase
    .from("sessions")
    .select("id, planned_distance_m, planned_duration_s, target_rpe, status")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError || !session) {
    throw new Error("Sesi tidak ditemukan.");
  }

  const { error: updateError } = await supabase
    .from("sessions")
    .update({ status: "completed" })
    .eq("id", sessionId)
    .eq("user_id", userId);

  if (updateError) {
    throw new Error("Gagal menandai sesi selesai.");
  }

  // Only create quick completion log if no prior log exists for this session
  const { data: existingLog } = await supabase
    .from("session_logs")
    .select("id")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  if (!existingLog) {
    const durS = session.planned_duration_s ?? 0;
    const rpe = session.target_rpe ?? 4;
    const { error: logError } = await supabase.from("session_logs").insert({
      session_id: sessionId,
      user_id: userId,
      actual_distance_m: session.planned_distance_m ?? 0,
      actual_duration_s: durS,
      rpe,
      srpe: calculateSrpe(durS, rpe),
      feeling: "good",
      source: "manual",
    });

    if (logError) {
      throw new Error("Gagal mencatat penyelesaian sesi.");
    }
  }
}

export async function logSessionManual(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string;
  rawInput: unknown;
}): Promise<ManualLogInput> {
  const { supabase, userId, sessionId, rawInput } = options;

  const parsed = manualLogSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues[0]?.message ?? "Data catatan sesi belum valid.",
    );
  }

  const { data: session, error: sessionErr } = await supabase
    .from("sessions")
    .select("id")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (sessionErr || !session) {
    throw new Error("Sesi tidak ditemukan.");
  }

  const actualDistanceM = Math.round(parsed.data.actualDistanceKm * 1000);
  const actualDurationS = Math.round(parsed.data.actualDurationMin * 60);
  const srpe = calculateSrpe(actualDurationS, parsed.data.rpe);

  const { error: logError } = await supabase.from("session_logs").insert({
    session_id: sessionId,
    user_id: userId,
    actual_distance_m: actualDistanceM,
    actual_duration_s: actualDurationS,
    rpe: parsed.data.rpe,
    srpe,
    feeling: parsed.data.feeling,
    notes: parsed.data.notes?.trim() || null,
    source: "manual",
  });

  if (logError) {
    throw new Error("Gagal menyimpan catatan manual.");
  }

  const { error: updateErr } = await supabase
    .from("sessions")
    .update({ status: "completed" })
    .eq("id", sessionId)
    .eq("user_id", userId);

  if (updateErr) {
    throw new Error("Gagal memperbarui status sesi.");
  }

  return parsed.data;
}

export async function skipSessionWithRecalculation(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string;
}): Promise<void> {
  const { supabase, userId, sessionId } = options;

  const { data: session, error: fetchErr } = await supabase
    .from("sessions")
    .select("id, plan_week_id, type")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr || !session) {
    throw new Error("Sesi tidak ditemukan.");
  }

  if (session.type === "race") {
    throw new Error("Hari Lomba tidak dapat dilewati.");
  }

  const { error: updateErr } = await supabase
    .from("sessions")
    .update({ status: "skipped" })
    .eq("id", sessionId)
    .eq("user_id", userId);

  if (updateErr) {
    throw new Error("Gagal menandai sesi terlewat.");
  }

  // Recalculate active week target_km excluding skipped running sessions
  const { data: weekSessions } = await supabase
    .from("sessions")
    .select("type, planned_distance_m, status")
    .eq("plan_week_id", session.plan_week_id)
    .eq("user_id", userId);

  if (weekSessions) {
    const activeMeters = weekSessions
      .filter(
        (s) =>
          isRunningSessionType(
            s.type as Parameters<typeof isRunningSessionType>[0],
          ) &&
          s.type !== "race" &&
          s.status !== "skipped",
      )
      .reduce((sum, s) => sum + (s.planned_distance_m ?? 0), 0);

    await supabase
      .from("plan_weeks")
      .update({ target_km: Math.round((activeMeters / 1000) * 10) / 10 })
      .eq("id", session.plan_week_id)
      .eq("user_id", userId);
  }
}

export async function rescheduleSessionValidated(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string;
  targetDate: string;
}): Promise<void> {
  const { supabase, userId, sessionId, targetDate } = options;

  const ctx = await fetchPlanValidationContext(supabase, userId);
  if (!ctx) {
    throw new Error("Rencana aktif tidak ditemukan.");
  }

  const check = validateSessionReschedule({
    weeks: ctx.bundle.weeks,
    sessions: ctx.bundle.sessions,
    sessionId,
    targetDate,
    planMeta: {
      startDate: ctx.bundle.plan.startDate,
      endDate: ctx.bundle.plan.endDate,
      generatorVersion: ctx.bundle.plan.generatorVersion,
      zones: ctx.zones,
      level: ctx.level,
    },
    input: ctx.input,
  });

  if (!check.allowed) {
    throw new Error(check.reason ?? "Perubahan jadwal tidak diizinkan.");
  }

  const current = ctx.bundle.sessions.find((s) => s.id === sessionId);
  if (!current) {
    throw new Error("Sesi tidak ditemukan.");
  }

  const isEasyOrRecovery =
    current.type === "easy" || current.type === "recovery";
  const restOnTarget = isEasyOrRecovery
    ? ctx.bundle.sessions.find(
        (s) => s.date === targetDate && s.type === "rest",
      )
    : undefined;

  const { error: moveError } = await supabase
    .from("sessions")
    .update({
      date: targetDate,
      plan_week_id: check.targetPlanWeekId,
      status: "moved",
      moved_from: current.movedFrom ?? current.date,
    })
    .eq("id", sessionId)
    .eq("user_id", userId);

  if (moveError) {
    throw new Error("Gagal memindahkan jadwal sesi.");
  }

  if (restOnTarget) {
    await supabase
      .from("sessions")
      .update({
        date: current.date,
        plan_week_id: current.planWeekId,
      })
      .eq("id", restOnTarget.id)
      .eq("user_id", userId);
  }

  for (const vol of check.updatedWeekVolumes) {
    await supabase
      .from("plan_weeks")
      .update({ target_km: vol.targetKm })
      .eq("id", vol.planWeekId)
      .eq("user_id", userId);
  }
}

export async function swapSessionsValidated(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionAId: string;
  sessionBId: string;
}): Promise<void> {
  const { supabase, userId, sessionAId, sessionBId } = options;

  const ctx = await fetchPlanValidationContext(supabase, userId);
  if (!ctx) {
    throw new Error("Rencana aktif tidak ditemukan.");
  }

  const check = validateSessionSwap({
    weeks: ctx.bundle.weeks,
    sessions: ctx.bundle.sessions,
    sessionAId,
    sessionBId,
    planMeta: {
      startDate: ctx.bundle.plan.startDate,
      endDate: ctx.bundle.plan.endDate,
      generatorVersion: ctx.bundle.plan.generatorVersion,
      zones: ctx.zones,
      level: ctx.level,
    },
    input: ctx.input,
  });

  if (!check.allowed) {
    throw new Error(check.reason ?? "Pertukaran sesi melanggar aturan aman.");
  }

  const sessionA = ctx.bundle.sessions.find((s) => s.id === sessionAId);
  const sessionB = ctx.bundle.sessions.find((s) => s.id === sessionBId);
  if (!sessionA || !sessionB) {
    throw new Error("Sesi tidak ditemukan.");
  }

  const [{ error: errA }, { error: errB }] = await Promise.all([
    supabase
      .from("sessions")
      .update({
        date: sessionB.date,
        plan_week_id: sessionB.planWeekId,
        status: "moved",
        moved_from: sessionA.movedFrom ?? sessionA.date,
      })
      .eq("id", sessionA.id)
      .eq("user_id", userId),
    supabase
      .from("sessions")
      .update({
        date: sessionA.date,
        plan_week_id: sessionA.planWeekId,
        status: "moved",
        moved_from: sessionB.movedFrom ?? sessionB.date,
      })
      .eq("id", sessionB.id)
      .eq("user_id", userId),
  ]);

  if (errA || errB) {
    throw new Error("Gagal menukar jadwal kedua sesi.");
  }
}

export async function activateRecoveryPause(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  days: 3 | 5 | 7;
  reason: "sick" | "injured";
  todayIso: string;
}): Promise<{
  pausedCount: number;
  resumeDateIso: string;
  reasonLabel: string;
}> {
  const { supabase, userId, days, reason, todayIso } = options;
  const endIso = addDaysIso(todayIso, days - 1);
  const resumeDateIso = addDaysIso(todayIso, days);

  const { data: plan } = await supabase
    .from("plans")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!plan) {
    throw new Error("Belum ada rencana latihan aktif yang bisa dijeda.");
  }

  const { data: weeks } = await supabase
    .from("plan_weeks")
    .select("id")
    .eq("plan_id", plan.id)
    .eq("user_id", userId);

  const weekIds = (weeks ?? []).map((w) => w.id);
  if (weekIds.length === 0) {
    return {
      pausedCount: 0,
      resumeDateIso,
      reasonLabel: reason === "sick" ? "Sedang Sakit" : "Pemulihan Cedera",
    };
  }

  const { data: toPause, error: fetchErr } = await supabase
    .from("sessions")
    .select("id, plan_week_id, type, status")
    .eq("user_id", userId)
    .in("plan_week_id", weekIds)
    .gte("date", todayIso)
    .lte("date", endIso)
    .eq("status", "scheduled");

  if (fetchErr) {
    throw new Error("Gagal memeriksa jadwal latihan untuk dijeda.");
  }

  const eligible = (toPause ?? []).filter(
    (s) => s.type !== "rest" && s.type !== "race",
  );

  if (eligible.length > 0) {
    const ids = eligible.map((s) => s.id);
    const recoveryTag =
      reason === "sick"
        ? "[Jeda Pemulihan] Dijeda sementara karena sakit."
        : "[Jeda Pemulihan] Dijeda sementara untuk pemulihan cedera.";
    const { error: pauseErr } = await supabase
      .from("sessions")
      .update({ status: "skipped", purpose: recoveryTag })
      .in("id", ids)
      .eq("user_id", userId);

    if (pauseErr) {
      throw new Error("Gagal mengaktifkan mode jeda pemulihan.");
    }

    // Recalculate week target_km cleanly across affected weeks
    const affectedWeekIds = Array.from(
      new Set(eligible.map((s) => s.plan_week_id)),
    );
    for (const wkId of affectedWeekIds) {
      const { data: wkSessions } = await supabase
        .from("sessions")
        .select("type, planned_distance_m, status")
        .eq("plan_week_id", wkId)
        .eq("user_id", userId);

      if (wkSessions) {
        const activeMeters = wkSessions
          .filter(
            (s) =>
              isRunningSessionType(
                s.type as Parameters<typeof isRunningSessionType>[0],
              ) &&
              s.type !== "race" &&
              s.status !== "skipped",
          )
          .reduce((sum, s) => sum + (s.planned_distance_m ?? 0), 0);

        await supabase
          .from("plan_weeks")
          .update({ target_km: Math.round((activeMeters / 1000) * 10) / 10 })
          .eq("id", wkId)
          .eq("user_id", userId);
      }
    }
  }

  return {
    pausedCount: eligible.length,
    resumeDateIso,
    reasonLabel: reason === "sick" ? "Sedang Sakit" : "Pemulihan Cedera",
  };
}
