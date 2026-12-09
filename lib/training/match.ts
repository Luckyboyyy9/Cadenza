import { diffDaysIso } from "@/lib/training/date";
import {
  isRunningSessionType,
  type DbSessionRow,
} from "@/lib/training/dashboard";

export interface TelemetrySplitSample {
  elapsedSec: number;
  speedMps: number;
  hr?: number;
}

/**
 * Computes aerobic decoupling percentage (EF half 1 vs half 2) for steady runs >= 45 min.
 * Returns null if duration < 45 min or HR/speed samples are insufficient.
 */
export function computeAerobicDecoupling(
  samples: TelemetrySplitSample[],
): number | null {
  const valid = samples.filter(
    (s) =>
      Number.isFinite(s.elapsedSec) &&
      Number.isFinite(s.speedMps) &&
      s.speedMps > 0.5 &&
      typeof s.hr === "number" &&
      s.hr >= 60 &&
      s.hr <= 230,
  );
  if (valid.length < 20) return null;

  const minSec = valid[0].elapsedSec;
  const maxSec = valid[valid.length - 1].elapsedSec;
  const durationSec = maxSec - minSec;
  if (durationSec < 2_700) {
    return null;
  }

  const midpointSec = minSec + durationSec / 2;
  const firstHalf = valid.filter((s) => s.elapsedSec <= midpointSec);
  const secondHalf = valid.filter((s) => s.elapsedSec > midpointSec);
  if (firstHalf.length < 8 || secondHalf.length < 8) return null;

  const avgEf = (arr: TelemetrySplitSample[]) => {
    const sumSpeed = arr.reduce((sum, s) => sum + s.speedMps, 0);
    const sumHr = arr.reduce((sum, s) => sum + (s.hr ?? 0), 0);
    if (sumHr <= 0) return 0;
    return sumSpeed / arr.length / (sumHr / arr.length);
  };

  const ef1 = avgEf(firstHalf);
  const ef2 = avgEf(secondHalf);
  if (ef1 <= 0) return null;

  const decoupling = ((ef1 - ef2) / ef1) * 100;
  return Math.round(decoupling * 10) / 10;
}

export function isoTimestampToLocalDate(
  startedAtIso: string,
  timezone = "Asia/Jakarta",
): string {
  const parsed = new Date(startedAtIso);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Timestamp aktivitas tidak valid.");
  }
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(parsed);
  } catch {
    return parsed.toISOString().slice(0, 10);
  }
}

export interface MatchSessionOptions {
  activity: {
    startedAtIso: string;
    distanceM: number;
    movingTimeS: number;
    isRunSport?: boolean;
  };
  candidateSessions: DbSessionRow[];
  alreadyMatchedSessionIds?: Set<string>;
  timezone?: string;
}

export interface MatchSessionResult {
  matchedSessionId: string | null;
  confidence: "exact" | "close" | "none";
  reason: string;
}

/**
 * Deterministically matches an external smartwatch/Strava activity to a planned Cadenza session
 * within +/- 1 calendar day based on running sport compatibility & distance closeness.
 */
export function matchSession(options: MatchSessionOptions): MatchSessionResult {
  const {
    activity,
    candidateSessions,
    alreadyMatchedSessionIds = new Set<string>(),
    timezone = "Asia/Jakarta",
  } = options;

  const activityDate = isoTimestampToLocalDate(activity.startedAtIso, timezone);
  const isRun = activity.isRunSport !== false;

  const eligible = candidateSessions.filter((session) => {
    if (alreadyMatchedSessionIds.has(session.id)) return false;
    if (session.type === "rest") return false;
    if (session.status === "skipped") return false;

    const delta = Math.abs(diffDaysIso(activityDate, session.date));
    if (delta > 1) return false;

    if (isRun) {
      return isRunningSessionType(session.type);
    }
    return !isRunningSessionType(session.type);
  });

  if (eligible.length === 0) {
    return {
      matchedSessionId: null,
      confidence: "none",
      reason: "Tidak ada sesi terencana dalam jendela ±1 hari yang cocok.",
    };
  }

  let bestSession: DbSessionRow | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestSameDay = false;

  for (const session of eligible) {
    const dayDiff = Math.abs(diffDaysIso(activityDate, session.date));
    const plannedM = Math.max(1_000, session.plannedDistanceM ?? 0);
    const distDiffRatio =
      session.plannedDistanceM && session.plannedDistanceM > 0
        ? Math.abs(activity.distanceM - plannedM) / plannedM
        : Math.abs(activity.movingTimeS - (session.plannedDurationS ?? 1_800)) /
          Math.max(600, session.plannedDurationS ?? 1_800);

    // Reject extreme mismatches (> 2.5x or < 0.35x) unless same day with small deviation
    if (distDiffRatio > 1.5 && dayDiff > 0) {
      continue;
    }

    const uncompletedBonus = session.status === "completed" ? 0.8 : 0;
    const score = dayDiff * 1.2 + distDiffRatio + uncompletedBonus;

    if (score < bestScore) {
      bestScore = score;
      bestSession = session;
      bestSameDay = dayDiff === 0;
    }
  }

  if (!bestSession) {
    return {
      matchedSessionId: null,
      confidence: "none",
      reason: "Selisih jarak terlalu jauh dari sesi terjadwal terdekat.",
    };
  }

  const confidence: MatchSessionResult["confidence"] =
    bestSameDay && bestScore < 0.35 ? "exact" : "close";

  return {
    matchedSessionId: bestSession.id,
    confidence,
    reason:
      confidence === "exact"
        ? "Cocok tepat di tanggal dan jarak sesi rencana."
        : "Cocok dengan sesi rencana terdekat (±1 hari).",
  };
}
