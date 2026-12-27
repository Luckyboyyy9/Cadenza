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

export interface FiveKmSplitSummary {
  kmLabel: string;
  durationS: number;
  paceSecPerKm: number;
}

export interface ActivityLapSplit {
  lapNumber: number;
  type: "work" | "recovery";
  distanceM: number;
  durationS: number;
  paceSecPerKm: number;
  avgHr: number | null;
  maxHr: number | null;
  avgCadenceSpm: number | null;
  avgStrideM: number | null;
  elevGainM: number | null;
}

export interface ActivityKmSplit {
  kmLabel: string;
  distanceM: number;
  durationS: number;
  paceSecPerKm: number;
  avgHr: number | null;
  maxHr: number | null;
  avgCadenceSpm: number | null;
  elevGainM: number | null;
}

export interface ActivityTelemetrySummary {
  firstHalfPaceSecPerKm: number | null;
  secondHalfPaceSecPerKm: number | null;
  fiveKmSplits: FiveKmSplitSummary[];
  bestEfforts: {
    d5kS?: number;
    d10kS?: number;
    d21kS?: number;
  };
  hasImpossiblePaceSpike: boolean;
  avgCadenceSpm?: number | null;
  maxHr?: number | null;
  avgStrideM?: number | null;
  calories?: number | null;
  hrZoneTimesSec?: number[] | null;
  laps?: ActivityLapSplit[];
  kmSplits?: ActivityKmSplit[];
}

const MIN_VALID_PACE_SEC_PER_KM = 150; // 2:30/km physical ceiling for non-elite GPS sanity
const MAX_VALID_SPEED_MPS = 8.5; // >30.6 km/h continuous GPS spike guard

/**
 * Extracts first/second half paces, 5 km splits, and fastest continuous 5K/10K/21K
 * segments from telemetry samples without storing any GPS coordinates.
 */
export function extractActivityTelemetrySplits(
  samples: TelemetrySplitSample[],
): ActivityTelemetrySummary | null {
  if (samples.length < 10) return null;

  const points: Array<{ distM: number; movingSec: number }> = [];
  let cumDistM = 0;
  let cumMovingSec = 0;
  let prevElapsed = samples[0]!.elapsedSec;
  let spikeCount = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (!Number.isFinite(s.elapsedSec) || !Number.isFinite(s.speedMps)) {
      continue;
    }
    const dt = i === 0 ? 0 : Math.max(0, s.elapsedSec - prevElapsed);
    prevElapsed = s.elapsedSec;
    if (dt > 15) continue; // ignore watch pause gaps > 15s

    if (s.speedMps > MAX_VALID_SPEED_MPS) {
      spikeCount += 1;
      continue;
    }
    const safeSpeed = Math.max(0, s.speedMps);
    const dd = safeSpeed * dt;
    // Count only active moving seconds (exclude stationary watch-pause segments)
    if (i === 0 || (dt > 0 && (dd > 0.25 || safeSpeed >= 0.3))) {
      cumDistM += dd;
      cumMovingSec += dt;
      points.push({ distM: cumDistM, movingSec: cumMovingSec });
    }
  }

  let hasSpike = spikeCount > Math.max(3, Math.floor(samples.length * 0.05));

  if (points.length < 10 || cumDistM < 800) {
    return null;
  }

  const startSec = points[0]!.movingSec;
  const totalDurS = points[points.length - 1]!.movingSec - startSec;
  if (totalDurS <= 0) return null;

  const avgPaceSec = totalDurS / (cumDistM / 1000);
  if (avgPaceSec < MIN_VALID_PACE_SEC_PER_KM) {
    hasSpike = true;
  }

  // First half vs second half by distance midpoint
  const halfDistM = cumDistM / 2;
  const midPoint =
    points.find((p) => p.distM >= halfDistM) ??
    points[Math.floor(points.length / 2)]!;
  const half1DurS = midPoint.movingSec - startSec;
  const half2DurS = points[points.length - 1]!.movingSec - midPoint.movingSec;
  const half2DistM = Math.max(1, cumDistM - midPoint.distM);

  const rawPace1 =
    midPoint.distM >= 300 && half1DurS > 0
      ? Math.round(half1DurS / (midPoint.distM / 1000))
      : null;
  const rawPace2 =
    half2DistM >= 300 && half2DurS > 0
      ? Math.round(half2DurS / (half2DistM / 1000))
      : null;

  const firstHalfPaceSecPerKm =
    rawPace1 && rawPace1 >= MIN_VALID_PACE_SEC_PER_KM ? rawPace1 : null;
  const secondHalfPaceSecPerKm =
    rawPace2 && rawPace2 >= MIN_VALID_PACE_SEC_PER_KM ? rawPace2 : null;

  // 5 km cumulative splits (moving time)
  const fiveKmSplits: FiveKmSplitSummary[] = [];
  let prevSplitDist = 0;
  let prevSplitSec = startSec;
  let nextMark = 5_000;
  for (const p of points) {
    if (p.distM >= nextMark) {
      const segDistM = p.distM - prevSplitDist;
      const segDurS = Math.round(p.movingSec - prevSplitSec);
      if (segDistM >= 4_500 && segDurS > 0) {
        const pace = Math.round(segDurS / (segDistM / 1000));
        if (pace >= MIN_VALID_PACE_SEC_PER_KM) {
          fiveKmSplits.push({
            kmLabel: `${Math.round(prevSplitDist / 1000)}–${Math.round(nextMark / 1000)} km`,
            durationS: segDurS,
            paceSecPerKm: pace,
          });
        }
      }
      prevSplitDist = p.distM;
      prevSplitSec = p.movingSec;
      nextMark += 5_000;
    }
  }

  // Sliding window fastest continuous segment for 5K / 10K / 21.097K
  const findBestSegment = (targetM: number): number | undefined => {
    if (cumDistM < targetM) return undefined;
    let left = 0;
    let bestSec: number | undefined;
    for (let right = 0; right < points.length; right++) {
      while (
        left < right &&
        points[right]!.distM - points[left + 1]!.distM >= targetM
      ) {
        left += 1;
      }
      const spanM = points[right]!.distM - points[left]!.distM;
      if (spanM >= targetM) {
        const dt = points[right]!.movingSec - points[left]!.movingSec;
        const normalizedSec = Math.round((dt / spanM) * targetM);
        const impliedPace = normalizedSec / (targetM / 1000);
        if (
          normalizedSec > 0 &&
          impliedPace >= MIN_VALID_PACE_SEC_PER_KM &&
          (bestSec === undefined || normalizedSec < bestSec)
        ) {
          bestSec = normalizedSec;
        }
      }
    }
    return bestSec;
  };

  return {
    firstHalfPaceSecPerKm,
    secondHalfPaceSecPerKm,
    fiveKmSplits,
    bestEfforts: {
      d5kS: findBestSegment(5_000),
      d10kS: findBestSegment(10_000),
      d21kS: findBestSegment(21_097),
    },
    hasImpossiblePaceSpike: hasSpike,
  };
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

/**
 * Extracts per-kilometer splits (pace, avg/max HR, cadence spm, elevation gain)
 * from raw time/distance/hr/cadence/altitude arrays without storing any GPS coordinates.
 */
export function extractKmSplitsFromStreams(options: {
  timeStream: ReadonlyArray<number | null>;
  distStream: ReadonlyArray<number | null>;
  hrStream?: ReadonlyArray<number | null> | null;
  cadenceStream?: ReadonlyArray<number | null> | null;
  altitudeStream?: ReadonlyArray<number | null> | null;
}): ActivityKmSplit[] {
  const { timeStream, distStream, hrStream, cadenceStream, altitudeStream } =
    options;
  const count = Math.min(timeStream.length, distStream.length);
  if (count < 10) return [];

  const splits: ActivityKmSplit[] = [];
  let targetKm = 1;
  let startIdx = 0;
  let segMovingSec = 0;

  for (let i = 1; i < count; i++) {
    const distAtI = distStream[i];
    const distAtPrev = distStream[i - 1];
    const timeAtI = timeStream[i];
    const timeAtPrev = timeStream[i - 1];

    if (
      typeof distAtI === "number" &&
      typeof distAtPrev === "number" &&
      typeof timeAtI === "number" &&
      typeof timeAtPrev === "number"
    ) {
      const stepDt = timeAtI - timeAtPrev;
      const stepDd = Math.max(0, distAtI - distAtPrev);
      // Exclude watch pause gaps (> 15s gap or stationary segments with < 0.25 m advance)
      if (
        stepDt > 0 &&
        stepDt <= 15 &&
        (stepDd > 0.25 || stepDd / stepDt >= 0.3)
      ) {
        segMovingSec += stepDt;
      }
    }

    const distAtStart = distStream[startIdx];
    const timeAtStart = timeStream[startIdx];

    if (
      typeof distAtI !== "number" ||
      typeof distAtStart !== "number" ||
      typeof timeAtI !== "number" ||
      typeof timeAtStart !== "number"
    ) {
      continue;
    }

    const isLast = i === count - 1;
    if (distAtI >= targetKm * 1000 || isLast) {
      const distM = distAtI - distAtStart;
      const elapsedDtS = timeAtI - timeAtStart;
      const dtS = segMovingSec > 0 ? segMovingSec : elapsedDtS;
      if (distM >= 80 && dtS > 0) {
        const hrs: number[] = [];
        const cads: number[] = [];
        let gainM = 0;

        for (let k = startIdx; k <= i; k++) {
          const hrVal = hrStream?.[k];
          if (typeof hrVal === "number" && hrVal >= 30 && hrVal <= 235) {
            hrs.push(hrVal);
          }
          const cadVal = cadenceStream?.[k];
          if (typeof cadVal === "number" && cadVal > 0 && cadVal < 260) {
            cads.push(cadVal < 130 ? cadVal * 2 : cadVal);
          }
          if (k > startIdx && altitudeStream) {
            const altCur = altitudeStream[k];
            const altPrev = altitudeStream[k - 1];
            if (
              typeof altCur === "number" &&
              typeof altPrev === "number" &&
              altCur > altPrev
            ) {
              gainM += altCur - altPrev;
            }
          }
        }

        const paceSecPerKm = Math.round(dtS / (distM / 1000));
        splits.push({
          kmLabel:
            isLast && distM < 920
              ? `Km ${targetKm} (${Math.round(distM)} m)`
              : `Km ${targetKm}`,
          distanceM: Math.round(distM),
          durationS: Math.round(dtS),
          paceSecPerKm,
          avgHr: hrs.length
            ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length)
            : null,
          maxHr: hrs.length ? Math.max(...hrs) : null,
          avgCadenceSpm: cads.length
            ? Math.round(cads.reduce((a, b) => a + b, 0) / cads.length)
            : null,
          elevGainM: altitudeStream ? Math.round(gainM) : null,
        });
      }
      startIdx = i;
      targetKm += 1;
      segMovingSec = 0;
    }
  }

  return splits;
}
