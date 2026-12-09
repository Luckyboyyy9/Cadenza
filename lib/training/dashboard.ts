import { addDaysIso, diffDaysIso, getDayOfWeekIso } from "@/lib/training/date";
import type {
  SessionStatus,
  SessionStep,
  SessionType,
  TrainingPhase,
} from "@/types/training";

export interface DbPlanWeekRow {
  id: string;
  weekIndex: number;
  phase: TrainingPhase;
  targetKm: number;
  isCutback: boolean;
}

export interface DbSessionRow {
  id: string;
  planWeekId: string;
  date: string; // YYYY-MM-DD
  type: SessionType;
  title: string;
  purpose: string | null;
  plannedDistanceM: number | null;
  plannedDurationS: number | null;
  structure: SessionStep[];
  targetPaceLowS: number | null;
  targetPaceHighS: number | null;
  targetRpe: number | null;
  status: SessionStatus;
  movedFrom: string | null;
  coachNote?: string | null;
  tips?: string[];
}

export interface DbSessionLogSummary {
  sessionId: string;
  actualDistanceM: number | null;
  actualDurationS: number | null;
  rpe: number | null;
  feeling: string | null;
}

export interface WeekStripDay {
  date: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  isToday: boolean;
  sessionId: string | null;
  sessionType: SessionType | null;
  status: SessionStatus | "rest" | "upcoming" | "missed";
}

export interface CadenzaLevelProgress {
  levelName: "Warm-up" | "Groove" | "Flow" | "Crescendo";
  xp: number;
  nextLevelXp: number;
  progressPct: number;
}

export interface TodayDashboardData {
  todayIso: string;
  todaySession: DbSessionRow | null;
  currentWeek: DbPlanWeekRow | null;
  weekStrip: WeekStripDay[];
  weekCompletedKm: number;
  weekTargetKm: number;
  weekProgressPct: number;
  streakWeeks: number;
  level: CadenzaLevelProgress;
  coachMessages: string[];
  raceDaysRemaining: number | null;
}

const RUNNING_TYPES = new Set<SessionType>([
  "easy",
  "long_run",
  "tempo",
  "interval",
  "hill_strides",
  "recovery",
  "race",
]);

export function isRunningSessionType(type: SessionType): boolean {
  return RUNNING_TYPES.has(type);
}

export function getMondayOfWeekIso(isoDate: string): string {
  const dow = getDayOfWeekIso(isoDate); // 0=Sun..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysIso(isoDate, offsetToMonday);
}

/**
 * Computes safe weekly consistency streak.
 * Rest days & cutback weeks never break streak; excess unplanned mileage gives 0 bonus.
 */
export function computeSafeWeeklyStreak(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  todayIso: string;
}): number {
  const { weeks, sessions, todayIso } = options;
  if (weeks.length === 0 || sessions.length === 0) return 0;

  const sessionsByWeekId = new Map<string, DbSessionRow[]>();
  for (const s of sessions) {
    const list = sessionsByWeekId.get(s.planWeekId) ?? [];
    list.push(s);
    sessionsByWeekId.set(s.planWeekId, list);
  }

  const orderedWeeks = [...weeks].sort((a, b) => a.weekIndex - b.weekIndex);
  let streak = 0;

  for (const week of orderedWeeks) {
    const weekSessions = sessionsByWeekId.get(week.id) ?? [];
    if (weekSessions.length === 0) continue;

    const latestDate = weekSessions.reduce(
      (max, s) => (s.date > max ? s.date : max),
      weekSessions[0].date,
    );
    const earliestDate = weekSessions.reduce(
      (min, s) => (s.date < min ? s.date : min),
      weekSessions[0].date,
    );

    if (earliestDate > todayIso) {
      break;
    }

    const activeSessions = weekSessions.filter((s) => s.type !== "rest");
    const completedCount = activeSessions.filter(
      (s) => s.status === "completed",
    ).length;

    const isWeekFinished = latestDate < todayIso;
    const isMajorityCompleted =
      activeSessions.length === 0 ||
      completedCount / activeSessions.length >= 0.6;

    if (week.isCutback && isWeekFinished) {
      // Cutback recovery weeks preserve streak cleanly when at least 1 session is kept
      if (completedCount >= 1 || activeSessions.length === 0) {
        streak += 1;
        continue;
      }
      streak = 0;
      continue;
    }

    if (isWeekFinished) {
      if (isMajorityCompleted) {
        streak += 1;
      } else {
        streak = 0;
      }
    } else if (completedCount > 0) {
      // Current active week contributes 1 once user has started completing planned sessions
      streak += 1;
    }
  }

  return streak;
}

/**
 * Computes Cadenza Level purely from planned session completions & RPE logs.
 * Never rewards unscheduled extra mileage (DESIGN.md Section 5.1).
 */
export function computeCadenzaLevel(options: {
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
}): CadenzaLevelProgress {
  const completedSessions = options.sessions.filter(
    (s) => s.status === "completed",
  );
  const logWithRpeCount = options.logs.filter((l) => l.rpe !== null).length;

  let xp = 0;
  for (const s of completedSessions) {
    xp += s.type === "mobility" || s.type === "strength" ? 15 : 25;
  }
  xp += logWithRpeCount * 10;

  if (xp < 150) {
    return {
      levelName: "Warm-up",
      xp,
      nextLevelXp: 150,
      progressPct: Math.min(100, Math.round((xp / 150) * 100)),
    };
  }
  if (xp < 450) {
    return {
      levelName: "Groove",
      xp,
      nextLevelXp: 450,
      progressPct: Math.min(100, Math.round(((xp - 150) / 300) * 100)),
    };
  }
  if (xp < 900) {
    return {
      levelName: "Flow",
      xp,
      nextLevelXp: 900,
      progressPct: Math.min(100, Math.round(((xp - 450) / 450) * 100)),
    };
  }

  return {
    levelName: "Crescendo",
    xp,
    nextLevelXp: 1200,
    progressPct: 100,
  };
}

/**
 * Deterministic CoachBubble text (max 3 short sentences, zero emojis).
 */
export function buildCoachBubbleLines(options: {
  todaySession: DbSessionRow | null;
  recentLogs: DbSessionLogSummary[];
  weekCompletedKm: number;
  weekTargetKm: number;
}): string[] {
  const { todaySession, recentLogs, weekCompletedKm, weekTargetKm } = options;

  const hasRecentPain = recentLogs.some((l) => l.feeling === "pain");
  if (hasRecentPain) {
    return [
      "Catatan terakhirmu menyebut ada nyeri.",
      "Utamakan pemulihan hari ini dan turunkan intensitas bila rasa tidak nyaman masih terasa.",
      "Kalau nyerinya bukan pegal biasa, stop dulu dan cek ke tenaga kesehatan.",
    ];
  }

  if (!todaySession || todaySession.type === "rest") {
    return [
      "Istirahat itu bagian dari latihan. Beneran.",
      "Hari ini otot dan tendonmu sedang memperbaiki diri agar siap untuk sesi berikutnya.",
    ];
  }

  if (todaySession.status === "completed") {
    return [
      "Kelar! Sesi hari ini sudah tercatat rapi.",
      `Progres minggu ini ${Math.round(weekCompletedKm * 10) / 10} dari ${Math.round(weekTargetKm * 10) / 10} km. Fokus hidrasi dan pemulihan sekarang.`,
    ];
  }

  if (
    todaySession.type === "tempo" ||
    todaySession.type === "interval" ||
    todaySession.type === "hill_strides"
  ) {
    return [
      "Hari kerja berkualitas. Pastikan warm-up easy kamu benar-benar rapi dulu ya.",
      "Jaga ritme sesuai target agar napas tetap terkontrol sampai pendinginan.",
    ];
  }

  if (todaySession.type === "long_run") {
    return [
      "Long run hari ini fokus bangun ketahanan aerobik, bukan adu cepat.",
      "Minum berkala jika cuaca terasa hangat dan lembap.",
    ];
  }

  return [
    "Santai aja hari ini. Pace ngobrol, bangun fondasi aerobik tanpa bikin kaki tegang.",
    "Kalau terasa lebih panas dari biasanya, patokannya cukup skala RPE ringan.",
  ];
}

export function buildTodayDashboard(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  raceDate: string | null;
  todayIso: string;
}): TodayDashboardData {
  const { weeks, sessions, logs, raceDate, todayIso } = options;

  // Prefer primary running/active session on todayIso
  const todayCandidates = sessions.filter((s) => s.date === todayIso);
  const todaySession =
    todayCandidates.find((s) => isRunningSessionType(s.type)) ??
    todayCandidates.find((s) => s.type !== "rest") ??
    todayCandidates[0] ??
    null;

  // Determine Monday..Sunday window containing todayIso
  const mondayIso = getMondayOfWeekIso(todayIso);
  const weekDates = Array.from({ length: 7 }, (_, i) =>
    addDaysIso(mondayIso, i),
  );

  // Locate current week matching todaySession or overlapping dates
  const currentWeek =
    (todaySession
      ? weeks.find((w) => w.id === todaySession.planWeekId)
      : undefined) ??
    (() => {
      const matchInWindow = sessions.find(
        (s) => s.date >= weekDates[0] && s.date <= weekDates[6],
      );
      return matchInWindow
        ? weeks.find((w) => w.id === matchInWindow.planWeekId)
        : weeks[0];
    })() ??
    null;

  const weekSessions = currentWeek
    ? sessions.filter((s) => s.planWeekId === currentWeek.id)
    : sessions.filter((s) => s.date >= weekDates[0] && s.date <= weekDates[6]);

  const weekStrip: WeekStripDay[] = weekDates.map((date) => {
    const daySessions = weekSessions.filter((s) => s.date === date);
    const primary =
      daySessions.find((s) => isRunningSessionType(s.type)) ??
      daySessions[0] ??
      null;

    let status: WeekStripDay["status"] = "rest";
    if (primary && primary.type !== "rest") {
      if (primary.status === "completed") {
        status = "completed";
      } else if (primary.status === "skipped") {
        status = "missed";
      } else if (date < todayIso && primary.status === "scheduled") {
        status = "missed";
      } else if (primary.status === "moved") {
        status = "moved";
      } else {
        status = "upcoming";
      }
    }

    return {
      date,
      dayOfWeek: getDayOfWeekIso(date),
      isToday: date === todayIso,
      sessionId: primary?.id ?? null,
      sessionType: primary?.type ?? null,
      status,
    };
  });

  const logsBySessionId = new Map<string, DbSessionLogSummary>();
  for (const log of logs) {
    logsBySessionId.set(log.sessionId, log);
  }

  let completedM = 0;
  for (const s of weekSessions) {
    if (!isRunningSessionType(s.type) || s.status !== "completed") continue;
    const log = logsBySessionId.get(s.id);
    completedM += log?.actualDistanceM ?? s.plannedDistanceM ?? 0;
  }

  const weekCompletedKm = Math.round((completedM / 1000) * 10) / 10;
  const weekTargetKm = currentWeek?.targetKm ?? 0;
  const weekProgressPct =
    weekTargetKm > 0
      ? Math.min(100, Math.round((weekCompletedKm / weekTargetKm) * 100))
      : 0;

  const streakWeeks = computeSafeWeeklyStreak({ weeks, sessions, todayIso });
  const level = computeCadenzaLevel({ sessions, logs });
  const coachMessages = buildCoachBubbleLines({
    todaySession,
    recentLogs: logs.slice(0, 5),
    weekCompletedKm,
    weekTargetKm,
  });

  const raceDaysRemaining = raceDate ? diffDaysIso(todayIso, raceDate) : null;

  return {
    todayIso,
    todaySession,
    currentWeek,
    weekStrip,
    weekCompletedKm,
    weekTargetKm,
    weekProgressPct,
    streakWeeks,
    level,
    coachMessages,
    raceDaysRemaining,
  };
}

export interface MonthCalendarCell {
  date: string;
  inCurrentMonth: boolean;
  isToday: boolean;
  sessions: DbSessionRow[];
}

/**
 * Builds a Monday-first 6-week (42-cell) calendar grid for a given year & 0-indexed month.
 */
export function buildMonthGrid(options: {
  year: number;
  monthIndex0: number;
  todayIso: string;
  sessions: DbSessionRow[];
}): MonthCalendarCell[] {
  const { year, monthIndex0, todayIso, sessions } = options;
  const monthStr = String(monthIndex0 + 1).padStart(2, "0");
  const firstOfMonth = `${year}-${monthStr}-01`;
  const gridStart = getMondayOfWeekIso(firstOfMonth);

  const byDate = new Map<string, DbSessionRow[]>();
  for (const s of sessions) {
    const arr = byDate.get(s.date) ?? [];
    arr.push(s);
    byDate.set(s.date, arr);
  }

  return Array.from({ length: 42 }, (_, idx) => {
    const date = addDaysIso(gridStart, idx);
    const cellMonth = Number(date.slice(5, 7)) - 1;
    return {
      date,
      inCurrentMonth: cellMonth === monthIndex0,
      isToday: date === todayIso,
      sessions: byDate.get(date) ?? [],
    };
  });
}
