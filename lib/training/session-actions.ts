import { z } from "zod";
import { diffDaysIso, getDayOfWeekIso } from "@/lib/training/date";
import {
  isRunningSessionType,
  type DbPlanWeekRow,
  type DbSessionRow,
} from "@/lib/training/dashboard";
import { validatePlan } from "@/lib/training/validate";
import type {
  GeneratedPlan,
  PlanInput,
  PlannedSession,
  PlannedWeek,
  SessionType,
} from "@/types/training";

export const manualLogSchema = z.object({
  actualDistanceKm: z
    .number()
    .min(0, "Jarak tidak boleh negatif.")
    .max(120, "Jarak maksimum 120 km per sesi."),
  actualDurationMin: z
    .number()
    .min(1, "Durasi minimal 1 menit.")
    .max(720, "Durasi maksimum 12 jam."),
  rpe: z.number().int().min(1).max(10),
  feeling: z.enum(["great", "good", "okay", "tired", "pain"]),
  notes: z.string().max(500).optional(),
});

export type ManualLogInput = z.infer<typeof manualLogSchema>;

export const quickCompleteSchema = z.object({
  sessionId: z.string().uuid("ID sesi tidak valid."),
});

export const rescheduleSessionSchema = z.object({
  sessionId: z.string().uuid("ID sesi tidak valid."),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD."),
});

export const swapSessionsSchema = z.object({
  sessionAId: z.string().uuid("ID sesi pertama tidak valid."),
  sessionBId: z.string().uuid("ID sesi kedua tidak valid."),
});

const HARD_SESSION_TYPES = new Set<SessionType>([
  "tempo",
  "interval",
  "hill_strides",
  "race",
]);

function toPlannedSession(
  row: DbSessionRow,
  weekIndex: number,
): PlannedSession {
  return {
    id: row.id,
    weekIndex,
    date: row.date,
    dayOfWeek: getDayOfWeekIso(row.date),
    type: row.type,
    title: row.title,
    purpose: row.purpose ?? "",
    plannedDistanceM: row.plannedDistanceM ?? 0,
    plannedDurationS: row.plannedDurationS ?? 0,
    structure: row.structure ?? [],
    targetPaceLowS: row.targetPaceLowS,
    targetPaceHighS: row.targetPaceHighS,
    targetRpe: row.targetRpe,
    isHard: HARD_SESSION_TYPES.has(row.type),
    status: row.status,
    movedFrom: row.movedFrom,
  };
}

/**
 * Reconstructs a GeneratedPlan snapshot from persisted DB rows so validatePlan()
 * can enforce all 12 safety rules before rescheduling or swapping sessions.
 */
export function buildGeneratedPlanFromDb(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  startDate: string;
  endDate: string;
  generatorVersion: string;
  zones: GeneratedPlan["zones"];
  level: GeneratedPlan["level"];
}): GeneratedPlan {
  const orderedWeeks = [...options.weeks].sort(
    (a, b) => a.weekIndex - b.weekIndex,
  );

  const plannedWeeks: PlannedWeek[] = orderedWeeks.map((week) => {
    const weekSessions = options.sessions
      .filter((s) => s.planWeekId === week.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((row) => toPlannedSession(row, week.weekIndex));

    const weekStartDate = weekSessions[0]?.date ?? options.startDate;

    return {
      weekIndex: week.weekIndex,
      startDate: weekStartDate,
      phase: week.phase,
      targetKm: week.targetKm,
      isCutback: week.isCutback,
      sessions: weekSessions,
    };
  });

  return {
    generatorVersion: options.generatorVersion,
    level: options.level,
    startDate: options.startDate,
    endDate: options.endDate,
    zones: options.zones,
    warnings: [],
    weeks: plannedWeeks,
  };
}

export interface RescheduleCheckResult {
  allowed: boolean;
  reason?: string;
  targetPlanWeekId: string;
  updatedWeekVolumes: Array<{ planWeekId: string; targetKm: number }>;
}

/**
 * Validates moving a session to targetDate against plan boundaries, consecutive hard rules,
 * rest-day guarantee, and full validatePlan() safety checks.
 */
export function validateSessionReschedule(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  sessionId: string;
  targetDate: string;
  planMeta: {
    startDate: string;
    endDate: string;
    generatorVersion: string;
    zones: GeneratedPlan["zones"];
    level: GeneratedPlan["level"];
  };
  input: PlanInput;
}): RescheduleCheckResult {
  const { weeks, sessions, sessionId, targetDate, planMeta, input } = options;

  const targetSession = sessions.find((s) => s.id === sessionId);
  if (!targetSession) {
    return {
      allowed: false,
      reason: "Sesi tidak ditemukan.",
      targetPlanWeekId: "",
      updatedWeekVolumes: [],
    };
  }

  if (targetSession.date === targetDate) {
    return {
      allowed: false,
      reason: "Tanggal tujuan sama dengan jadwal sesi saat ini.",
      targetPlanWeekId: targetSession.planWeekId,
      updatedWeekVolumes: [],
    };
  }

  if (targetSession.type === "race") {
    return {
      allowed: false,
      reason: "Tanggal Hari Lomba tidak dapat digeser dari sini.",
      targetPlanWeekId: targetSession.planWeekId,
      updatedWeekVolumes: [],
    };
  }

  if (targetDate < planMeta.startDate || targetDate > planMeta.endDate) {
    return {
      allowed: false,
      reason: "Tanggal tujuan berada di luar rentang rencana aktifmu.",
      targetPlanWeekId: targetSession.planWeekId,
      updatedWeekVolumes: [],
    };
  }

  const targetDow = getDayOfWeekIso(targetDate);
  if (
    isRunningSessionType(targetSession.type) &&
    !input.availability.daysAvailable.includes(targetDow)
  ) {
    return {
      allowed: false,
      reason:
        "Hari tujuan tersebut disetel sebagai hari libur wajib pada jadwalmu.",
      targetPlanWeekId: targetSession.planWeekId,
      updatedWeekVolumes: [],
    };
  }

  // Keep session inside its week if possible, otherwise map to the closest week containing targetDate
  const currentWeekIdx =
    weeks.find((w) => w.id === targetSession.planWeekId)?.weekIndex ?? 1;
  const weekOffset =
    Math.floor(diffDaysIso(planMeta.startDate, targetDate) / 7) + 1;
  const destinationWeek =
    weeks.find((w) => w.weekIndex === weekOffset) ??
    weeks.find((w) => w.weekIndex === currentWeekIdx) ??
    weeks[0];

  // Ensure moving into destination doesn't violate rest days or consecutive hard workouts
  const mutatedSessions: DbSessionRow[] = sessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          date: targetDate,
          planWeekId: destinationWeek.id,
          status: "moved",
          movedFrom: s.movedFrom ?? s.date,
        }
      : s,
  );

  const updatedWeekVolumes: Array<{ planWeekId: string; targetKm: number }> =
    [];
  const mutatedWeeks: DbPlanWeekRow[] = weeks.map((w) => {
    const sumM = mutatedSessions
      .filter(
        (s) =>
          s.planWeekId === w.id &&
          isRunningSessionType(s.type) &&
          s.type !== "race" &&
          s.status !== "skipped",
      )
      .reduce((acc, s) => acc + (s.plannedDistanceM ?? 0), 0);
    const nextKm = Math.round((sumM / 1000) * 10) / 10;
    if (nextKm !== w.targetKm) {
      updatedWeekVolumes.push({ planWeekId: w.id, targetKm: nextKm });
    }
    return { ...w, targetKm: nextKm };
  });

  const candidatePlan = buildGeneratedPlanFromDb({
    weeks: mutatedWeeks,
    sessions: mutatedSessions,
    ...planMeta,
  });

  const validation = validatePlan(candidatePlan, input);
  if (!validation.valid) {
    return {
      allowed: false,
      reason:
        validation.violations[0]?.message ??
        "Perubahan jadwal ini melanggar aturan keselamatan latihan.",
      targetPlanWeekId: destinationWeek.id,
      updatedWeekVolumes: [],
    };
  }

  return {
    allowed: true,
    targetPlanWeekId: destinationWeek.id,
    updatedWeekVolumes,
  };
}

/**
 * Validates swapping the scheduled dates of two sessions with full 12-rule verification.
 */
export function validateSessionSwap(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  sessionAId: string;
  sessionBId: string;
  planMeta: {
    startDate: string;
    endDate: string;
    generatorVersion: string;
    zones: GeneratedPlan["zones"];
    level: GeneratedPlan["level"];
  };
  input: PlanInput;
}): { allowed: boolean; reason?: string } {
  const { weeks, sessions, sessionAId, sessionBId, planMeta, input } = options;

  if (sessionAId === sessionBId) {
    return { allowed: false, reason: "Pilih sesi yang berbeda untuk ditukar." };
  }

  const sessionA = sessions.find((s) => s.id === sessionAId);
  const sessionB = sessions.find((s) => s.id === sessionBId);

  if (!sessionA || !sessionB) {
    return { allowed: false, reason: "Salah satu sesi tidak ditemukan." };
  }

  if (sessionA.type === "race" || sessionB.type === "race") {
    return {
      allowed: false,
      reason: "Hari Lomba tidak dapat ditukar jadwalnya.",
    };
  }

  const mutatedSessions: DbSessionRow[] = sessions.map((s) => {
    if (s.id === sessionA.id) {
      return {
        ...s,
        date: sessionB.date,
        planWeekId: sessionB.planWeekId,
        status: "moved",
        movedFrom: s.movedFrom ?? s.date,
      };
    }
    if (s.id === sessionB.id) {
      return {
        ...s,
        date: sessionA.date,
        planWeekId: sessionA.planWeekId,
        status: "moved",
        movedFrom: s.movedFrom ?? s.date,
      };
    }
    return s;
  });

  const candidatePlan = buildGeneratedPlanFromDb({
    weeks,
    sessions: mutatedSessions,
    ...planMeta,
  });

  const validation = validatePlan(candidatePlan, input);
  if (!validation.valid) {
    return {
      allowed: false,
      reason:
        validation.violations[0]?.message ??
        "Tukar jadwal ini melanggar aturan pemulihan antar sesi.",
    };
  }

  return { allowed: true };
}
