import {
  buildMonthGrid,
  isRunningSessionType,
  type DbPlanWeekRow,
  type DbSessionLogSummary,
  type DbSessionRow,
} from "@/lib/training/dashboard";
import {
  addDaysIso,
  formatTimestampDateInTimezone,
  getDayOfWeekIso,
  getMondayOfWeekIso,
} from "@/lib/training/date";
import { formatPaceSecPerKmId, formatTimeHmsId } from "@/lib/training/progress";
import type { SecondaryRaceInput, TrainingPhase } from "@/types/training";

export interface IntegratedCalendarActivity {
  id: string;
  provider: string;
  matchedSessionId: string | null;
  startedAt: string;
  distanceM: number;
  movingTimeS: number;
  avgHr: number | null;
  elevationM: number | null;
  title?: string | null;
}

export interface IntegratedCalendarDayActivity {
  activityId: string;
  dateIso: string;
  provider: string;
  sourceLabel: string;
  distanceM: number;
  distanceKm: number;
  movingTimeS: number;
  durationLabel: string;
  paceLabel: string;
  avgHr: number | null;
  matchedSessionId: string | null;
  isMatched: boolean;
}

export interface IntegratedMonthWeekSummary {
  weekStartIso: string;
  weekEndIso: string;
  planWeekIndex: number | null;
  phase: TrainingPhase | null;
  isCutback: boolean;
  plannedKm: number;
  completedKm: number;
  completedSessionCount: number;
  totalActiveSessionCount: number;
  unmatchedRunCount: number;
}

export interface IntegratedRaceMarker {
  dateIso: string;
  title: string;
  role: "main" | "secondary";
  priorityLabel: string;
  distanceKm: number;
}

export interface IntegratedAgendaEntry {
  dateIso: string;
  kind: "race" | "session" | "unmatched_activity";
  title: string;
  subtitle: string;
  statusTag: string;
  href: string;
  isCompleted: boolean;
  isHard: boolean;
  isRace: boolean;
}

const HARD_TYPES = new Set(["tempo", "interval", "hill_strides", "race"]);

/**
 * FR-62: Builds a pure unified calendar model across planned sessions, completed
 * watch/manual activities, recovery/taper weeks, and registered races without
 * creating a second source of truth or mutating any plan rows.
 */
export function buildIntegratedCalendarData(options: {
  monthAnchorDate: string; // YYYY-MM-DD inside target month
  todayIso: string;
  timezone: string;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  activities: IntegratedCalendarActivity[];
  mainRaceDate: string | null;
  mainRaceTitle: string;
  mainRaceDistanceM: number;
  secondaryRaces: SecondaryRaceInput[];
}): {
  monthCells: ReturnType<typeof buildMonthGrid>;
  activitiesByDate: Map<string, IntegratedCalendarDayActivity[]>;
  racesByDate: Map<string, IntegratedRaceMarker[]>;
  weekRowSummaries: IntegratedMonthWeekSummary[];
  agendaEntries: IntegratedAgendaEntry[];
} {
  const {
    monthAnchorDate,
    todayIso,
    timezone,
    weeks,
    sessions,
    logs,
    activities,
    mainRaceDate,
    mainRaceTitle,
    mainRaceDistanceM,
    secondaryRaces,
  } = options;

  const yearNum = Number(monthAnchorDate.slice(0, 4));
  const monthIdx0 = Number(monthAnchorDate.slice(5, 7)) - 1;
  const monthCells = buildMonthGrid({
    year: yearNum,
    monthIndex0: monthIdx0,
    sessions,
    todayIso,
  });

  const weekMap = new Map(weeks.map((w) => [w.id, w]));
  const logBySession = new Map<string, DbSessionLogSummary>();
  for (const log of logs) {
    if (!logBySession.has(log.sessionId)) {
      logBySession.set(log.sessionId, log);
    }
  }

  // Group normalized activities by local calendar date (dedupe same-day duplicate watch/manual)
  const activitiesByDate = new Map<string, IntegratedCalendarDayActivity[]>();
  const matchedActivityBySession = new Map<
    string,
    IntegratedCalendarDayActivity
  >();

  const sortedActs = [...activities].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt),
  );

  for (const act of sortedActs) {
    if (act.distanceM < 300 || act.movingTimeS < 60) continue;
    const dateIso = formatTimestampDateInTimezone(act.startedAt, timezone);
    const paceSec = Math.round(act.movingTimeS / (act.distanceM / 1000));
    const item: IntegratedCalendarDayActivity = {
      activityId: act.id,
      dateIso,
      provider: act.provider,
      sourceLabel: act.provider === "manual" ? "Catat Manual" : "Jam Tangan",
      distanceM: act.distanceM,
      distanceKm: Math.round((act.distanceM / 1000) * 10) / 10,
      movingTimeS: act.movingTimeS,
      durationLabel: formatTimeHmsId(act.movingTimeS),
      paceLabel: paceSec >= 150 ? formatPaceSecPerKmId(paceSec) : "—",
      avgHr: act.avgHr,
      matchedSessionId: act.matchedSessionId,
      isMatched: Boolean(act.matchedSessionId),
    };

    const existingList = activitiesByDate.get(dateIso) ?? [];
    const hasNearDup = existingList.some(
      (prev) =>
        Math.abs(prev.distanceM - item.distanceM) <=
          Math.max(200, prev.distanceM * 0.08) &&
        prev.matchedSessionId === item.matchedSessionId,
    );
    if (!hasNearDup) {
      existingList.push(item);
      activitiesByDate.set(dateIso, existingList);
    }
    if (
      act.matchedSessionId &&
      !matchedActivityBySession.has(act.matchedSessionId)
    ) {
      matchedActivityBySession.set(act.matchedSessionId, item);
    }
  }

  // Group registered races (A-Race + secondary B/C-Races) by date
  const racesByDate = new Map<string, IntegratedRaceMarker[]>();
  if (mainRaceDate) {
    racesByDate.set(mainRaceDate, [
      {
        dateIso: mainRaceDate,
        title: mainRaceTitle,
        role: "main",
        priorityLabel: "Lomba Utama",
        distanceKm: Math.round((mainRaceDistanceM / 1000) * 10) / 10,
      },
    ]);
  }
  for (const sr of secondaryRaces) {
    const arr = racesByDate.get(sr.date) ?? [];
    arr.push({
      dateIso: sr.date,
      title: sr.name,
      role: "secondary",
      priorityLabel:
        sr.priority === "tune_up" ? "Lomba Uji Coba" : "Lomba Santai",
      distanceKm: Math.round((sr.distanceM / 1000) * 10) / 10,
    });
    racesByDate.set(sr.date, arr);
  }

  // Compute weekly row summaries matching the monthCells 7-day Monday..Sunday grid
  const weekRowSummaries: IntegratedMonthWeekSummary[] = [];
  for (let rowStart = 0; rowStart < monthCells.length; rowStart += 7) {
    const slice = monthCells.slice(rowStart, rowStart + 7);
    if (slice.length === 0) continue;
    const weekStartIso = slice[0]!.date;
    const weekEndIso = slice[slice.length - 1]!.date;

    let planWeek: DbPlanWeekRow | null = null;
    let plannedM = 0;
    let completedM = 0;
    let completedSessionCount = 0;
    let totalActiveSessionCount = 0;
    let unmatchedRunCount = 0;

    for (const cell of slice) {
      for (const s of cell.sessions) {
        if (!planWeek) {
          planWeek = weekMap.get(s.planWeekId) ?? null;
        }
        if (s.type === "rest" || s.status === "skipped") continue;
        totalActiveSessionCount += 1;
        if (isRunningSessionType(s.type) && s.plannedDistanceM) {
          plannedM += s.plannedDistanceM;
        }
        if (s.status === "completed") {
          completedSessionCount += 1;
          const act = matchedActivityBySession.get(s.id);
          const log = logBySession.get(s.id);
          if (act) {
            completedM += act.distanceM;
          } else if (log?.actualDistanceM) {
            completedM += log.actualDistanceM;
          } else if (s.plannedDistanceM && isRunningSessionType(s.type)) {
            completedM += s.plannedDistanceM;
          }
        }
      }

      // Include unmatched watch/manual runs on that day so total completed km reflects actual work
      const dayActs = activitiesByDate.get(cell.date) ?? [];
      for (const da of dayActs) {
        if (!da.isMatched) {
          unmatchedRunCount += 1;
          completedM += da.distanceM;
        }
      }
    }

    weekRowSummaries.push({
      weekStartIso,
      weekEndIso,
      planWeekIndex: planWeek?.weekIndex ?? null,
      phase: planWeek?.phase ?? null,
      isCutback: planWeek?.isCutback ?? false,
      plannedKm:
        planWeek && plannedM > 0
          ? Math.round((plannedM / 1000) * 10) / 10
          : (planWeek?.targetKm ?? Math.round((plannedM / 1000) * 10) / 10),
      completedKm: Math.round((completedM / 1000) * 10) / 10,
      completedSessionCount,
      totalActiveSessionCount,
      unmatchedRunCount,
    });
  }

  // Chronological agenda entries covering the visible month cells (filtering out empty rest noise unless race/activity)
  const agendaEntries: IntegratedAgendaEntry[] = [];
  const monthPrefix = monthAnchorDate.slice(0, 7);
  for (const cell of monthCells) {
    if (!cell.date.startsWith(monthPrefix)) continue;

    const races = racesByDate.get(cell.date) ?? [];
    for (const r of races) {
      agendaEntries.push({
        dateIso: cell.date,
        kind: "race",
        title: r.title,
        subtitle: `${r.priorityLabel} · ${r.distanceKm} km`,
        statusTag: cell.date < todayIso ? "Selesai/Lewat" : "Hari Lomba",
        href: "/plan/races",
        isCompleted: cell.date < todayIso,
        isHard: true,
        isRace: true,
      });
    }

    for (const s of cell.sessions) {
      if (s.type === "rest") continue;
      const kmStr = s.plannedDistanceM
        ? `${(s.plannedDistanceM / 1000).toFixed(1).replace(".", ",")} km`
        : s.plannedDurationS
          ? `${Math.round(s.plannedDurationS / 60)} menit`
          : "Terjadwal";
      const statusLabel =
        s.status === "completed"
          ? "Selesai"
          : s.status === "skipped"
            ? "Dilewati"
            : s.status === "moved"
              ? "Dipindah"
              : cell.date < todayIso
                ? "Terlewat"
                : "Terjadwal";
      agendaEntries.push({
        dateIso: cell.date,
        kind: "session",
        title: s.title,
        subtitle: `${kmStr}`,
        statusTag: statusLabel,
        href: `/plan/${s.id}`,
        isCompleted: s.status === "completed",
        isHard: HARD_TYPES.has(s.type),
        isRace: s.type === "race",
      });
    }

    const dayActs = activitiesByDate.get(cell.date) ?? [];
    for (const da of dayActs) {
      if (da.isMatched) continue;
      agendaEntries.push({
        dateIso: cell.date,
        kind: "unmatched_activity",
        title: `Aktivitas ${da.sourceLabel} (${da.distanceKm.toFixed(1).replace(".", ",")} km)`,
        subtitle: `${da.durationLabel} · ${da.paceLabel}`,
        statusTag: "Terekam",
        href: `/progress/compare?a=${da.activityId}`,
        isCompleted: true,
        isHard: false,
        isRace: false,
      });
    }
  }

  return {
    monthCells,
    activitiesByDate,
    racesByDate,
    weekRowSummaries,
    agendaEntries,
  };
}

/** Ensures a clean Monday..Sunday span helper is exported for calendar unit tests. */
export function resolvePlanWeekSpanIso(
  planStartDate: string,
  weekIndex: number,
): { startIso: string; endIso: string } {
  const week1Monday = getMondayOfWeekIso(planStartDate);
  const offset = (Math.max(1, weekIndex) - 1) * 7;
  const startIso = addDaysIso(week1Monday, offset);
  const endIso = addDaysIso(startIso, 6);
  // Keep dow sanity reference used cleanly
  void getDayOfWeekIso(startIso);
  return { startIso, endIso };
}
