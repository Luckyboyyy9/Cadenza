import { addDaysIso } from "@/lib/training/date";
import { validateSecondaryRaceSchedule } from "@/lib/training/onboarding-schema";
import type {
  PlannedSession,
  PlannedWeek,
  RaceSurface,
  SecondaryRaceInput,
  TrainingPhase,
} from "@/types/training";

export interface GoalSnapshotForEdit {
  distanceM: number;
  raceDate?: string | null;
  targetTimeS?: number | null;
  surface: RaceSurface;
  eventName?: string | null;
  elevationGainM?: number | null;
  maxAltitudeM?: number | null;
  secondaryRaces: SecondaryRaceInput[];
}

export interface PromoteCandidateRace {
  name: string;
  date: string;
  distanceM: number;
  surface: RaceSurface;
  elevationGainM?: number;
  maxAltitudeM?: number;
  targetTimeS?: number;
}

export type PromoteDemoteOption = "tune_up" | "fun_run" | "drop";

export type PromoteRaceResult =
  | {
      ok: false;
      error: string;
    }
  | {
      ok: true;
      nextGoal: {
        distanceM: number;
        raceDate: string;
        targetTimeS?: number;
        surface: RaceSurface;
        eventName: string;
        elevationGainM?: number;
        maxAltitudeM?: number;
        secondaryRaces: SecondaryRaceInput[];
      };
      demotedPreviousRace: SecondaryRaceInput | null;
      demotionSkippedReason: string | null;
      droppedIncompatibleSecondaryRaces: SecondaryRaceInput[];
    };

function formatDistanceLabelKm(distanceM: number): string {
  const km = Math.round((distanceM / 1000) * 10) / 10;
  return Number.isInteger(km) ? `${km}K` : `${km} km`;
}

/**
 * Promotes either an existing secondary race or a newly entered race ticket
 * into the primary A-Race, while optionally demoting the previous main race
 * into a secondary race when FR-48b distance & spacing rules allow.
 */
export function promoteRaceToMainGoal(params: {
  currentGoal: GoalSnapshotForEdit;
  todayIso: string;
  candidate: PromoteCandidateRace;
  existingSecondaryRaceId?: string;
  demotePreviousTo?: PromoteDemoteOption;
  makeNewId: () => string;
}): PromoteRaceResult {
  const {
    currentGoal,
    todayIso,
    candidate,
    existingSecondaryRaceId,
    demotePreviousTo = "tune_up",
    makeNewId,
  } = params;

  const trimmedName = candidate.name.trim();
  if (trimmedName.length < 2) {
    return {
      ok: false,
      error: "Nama Lomba Utama baru minimal 2 karakter.",
    };
  }

  const minMainDate = addDaysIso(todayIso, 14);
  if (candidate.date < minMainDate) {
    return {
      ok: false,
      error: `Tanggal Lomba Utama minimal 14 hari dari hari ini (${minMainDate}) agar tersedia fase latihan dan pemulihan aman.`,
    };
  }

  if (candidate.distanceM < 3_000 || candidate.distanceM > 170_000) {
    return {
      ok: false,
      error: "Jarak Lomba Utama harus antara 3 km hingga 170 km.",
    };
  }

  // Filter out promoted secondary race (by id or exact match fallback)
  const remainingRaw = currentGoal.secondaryRaces.filter((sr) => {
    if (existingSecondaryRaceId && sr.id === existingSecondaryRaceId) {
      return false;
    }
    if (
      !existingSecondaryRaceId &&
      sr.date === candidate.date &&
      sr.distanceM === candidate.distanceM &&
      sr.name.trim().toLowerCase() === trimmedName.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  // Keep only secondary races that remain compatible with the new A-Race under FR-48b
  const keptSecondary: SecondaryRaceInput[] = [];
  const droppedIncompatibleSecondaryRaces: SecondaryRaceInput[] = [];

  for (const sr of remainingRaw) {
    const err = validateSecondaryRaceSchedule({
      candidate: sr,
      mainDistanceM: candidate.distanceM,
      mainRaceDate: candidate.date,
      todayIso,
      otherRaces: keptSecondary,
    });
    if (!err && keptSecondary.length < 3) {
      keptSecondary.push(sr);
    } else {
      droppedIncompatibleSecondaryRaces.push(sr);
    }
  }

  // Optionally demote previous main A-Race to secondary race
  let demotedPreviousRace: SecondaryRaceInput | null = null;
  let demotionSkippedReason: string | null = null;

  if (demotePreviousTo !== "drop") {
    const prevDate = currentGoal.raceDate ?? null;
    if (!prevDate) {
      demotionSkippedReason =
        "Target sebelumnya berupa blok latihan tanpa tanggal lomba, sehingga langsung beralih ke Lomba Utama baru.";
    } else if (prevDate < todayIso) {
      demotionSkippedReason = null;
    } else if (keptSecondary.length >= 3) {
      demotionSkippedReason =
        "Daftar lomba sisipan sudah penuh (maksimal 3 lomba).";
    } else {
      const candidateDemotion: SecondaryRaceInput = {
        id: makeNewId(),
        name:
          currentGoal.eventName?.trim() ||
          `Lomba ${formatDistanceLabelKm(currentGoal.distanceM)}`,
        date: prevDate,
        distanceM: currentGoal.distanceM,
        surface: currentGoal.surface,
        elevationGainM: currentGoal.elevationGainM ?? undefined,
        maxAltitudeM: currentGoal.maxAltitudeM ?? undefined,
        priority: demotePreviousTo,
      };
      const demoteErr = validateSecondaryRaceSchedule({
        candidate: candidateDemotion,
        mainDistanceM: candidate.distanceM,
        mainRaceDate: candidate.date,
        todayIso,
        otherRaces: keptSecondary,
      });
      if (demoteErr) {
        demotionSkippedReason = demoteErr;
      } else {
        demotedPreviousRace = candidateDemotion;
        keptSecondary.push(demotedPreviousRace);
      }
    }
  }

  const nextSecondaryRaces = [...keptSecondary].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  // FR-49b: Road <= 42.2 km only supports target finish time
  const normalizedTargetTimeS =
    candidate.surface === "road" && candidate.distanceM <= 42_200
      ? (candidate.targetTimeS ?? undefined)
      : undefined;

  return {
    ok: true,
    nextGoal: {
      distanceM: candidate.distanceM,
      raceDate: candidate.date,
      targetTimeS: normalizedTargetTimeS,
      surface: candidate.surface,
      eventName: trimmedName,
      elevationGainM:
        candidate.surface === "trail" ? candidate.elevationGainM : undefined,
      maxAltitudeM:
        candidate.surface === "trail" ? candidate.maxAltitudeM : undefined,
      secondaryRaces: nextSecondaryRaces,
    },
    demotedPreviousRace,
    demotionSkippedReason,
    droppedIncompatibleSecondaryRaces,
  };
}

export interface DbWeekForDiff {
  id: string;
  weekIndex: number;
  phase: string;
  targetKm: number;
  targetElevationM?: number | null;
  isCutback: boolean;
}

export interface DbSessionForDiff {
  id: string;
  planWeekId: string;
  date: string;
  status: string;
}

export interface PlanResyncDiff {
  deletableSessionIds: string[];
  protectedDates: Set<string>;
  weeksToUpdate: Array<{
    id: string;
    weekIndex: number;
    phase: TrainingPhase;
    targetKm: number;
    targetElevationM: number | null;
    isCutback: boolean;
  }>;
  weeksToInsert: PlannedWeek[];
  weekIdsToDelete: string[];
  sessionsToInsert: Array<{
    weekIndex: number;
    existingPlanWeekId: string | null;
    session: PlannedSession;
  }>;
}

/**
 * Computes an exact non-destructive plan resync diff between DB state
 * and a newly generated plan. Past dates (< todayIso), completed sessions,
 * and sessions with existing logs are never deleted or overwritten.
 */
export function computePlanResyncDiff(params: {
  todayIso: string;
  dbWeeks: ReadonlyArray<DbWeekForDiff>;
  dbSessions: ReadonlyArray<DbSessionForDiff>;
  loggedSessionIds: ReadonlySet<string>;
  generatedWeeks: ReadonlyArray<PlannedWeek>;
}): PlanResyncDiff {
  const { todayIso, dbWeeks, dbSessions, loggedSessionIds, generatedWeeks } =
    params;

  const deletableSessionIds: string[] = [];
  const protectedDates = new Set<string>();
  const protectedWeekIds = new Set<string>();

  for (const s of dbSessions) {
    const isProtected =
      s.date < todayIso ||
      s.status === "completed" ||
      loggedSessionIds.has(s.id);
    if (isProtected) {
      protectedDates.add(s.date);
      protectedWeekIds.add(s.planWeekId);
    } else {
      deletableSessionIds.push(s.id);
    }
  }

  const dbWeekByIndex = new Map<number, DbWeekForDiff>();
  for (const w of dbWeeks) {
    dbWeekByIndex.set(w.weekIndex, w);
  }

  let maxGeneratedWeekIndex = 0;
  for (const w of generatedWeeks) {
    if (w.weekIndex > maxGeneratedWeekIndex) {
      maxGeneratedWeekIndex = w.weekIndex;
    }
  }

  const weeksToUpdate: PlanResyncDiff["weeksToUpdate"] = [];
  const weeksToInsert: PlannedWeek[] = [];

  for (const genWeek of generatedWeeks) {
    const weekEndIso = addDaysIso(genWeek.startDate, 6);
    const existingDbWeek = dbWeekByIndex.get(genWeek.weekIndex);

    if (existingDbWeek) {
      if (weekEndIso >= todayIso) {
        weeksToUpdate.push({
          id: existingDbWeek.id,
          weekIndex: genWeek.weekIndex,
          phase: genWeek.phase,
          targetKm: genWeek.targetKm,
          targetElevationM: genWeek.targetElevationM ?? null,
          isCutback: genWeek.isCutback,
        });
      }
    } else if (weekEndIso >= todayIso) {
      weeksToInsert.push(genWeek);
    }
  }

  const weekIdsToDelete: string[] = [];
  for (const dbWeek of dbWeeks) {
    if (
      dbWeek.weekIndex > maxGeneratedWeekIndex &&
      !protectedWeekIds.has(dbWeek.id)
    ) {
      weekIdsToDelete.push(dbWeek.id);
    }
  }

  const sessionsToInsert: PlanResyncDiff["sessionsToInsert"] = [];
  for (const genWeek of generatedWeeks) {
    const existingDbWeek = dbWeekByIndex.get(genWeek.weekIndex);
    for (const s of genWeek.sessions) {
      if (s.date < todayIso) continue;
      if (protectedDates.has(s.date)) continue;
      sessionsToInsert.push({
        weekIndex: genWeek.weekIndex,
        existingPlanWeekId: existingDbWeek?.id ?? null,
        session: s,
      });
    }
  }

  return {
    deletableSessionIds,
    protectedDates,
    weeksToUpdate,
    weeksToInsert,
    weekIdsToDelete,
    sessionsToInsert,
  };
}
