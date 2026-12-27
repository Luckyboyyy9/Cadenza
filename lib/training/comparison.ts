import {
  isRunningSessionType,
  type DbSessionRow,
} from "@/lib/training/dashboard";
import {
  diffDaysIso,
  formatTimestampDateInTimezone,
} from "@/lib/training/date";
import type { ActivityTelemetrySummary } from "@/lib/training/match";
import { formatPaceSecPerKmId, formatTimeHmsId } from "@/lib/training/progress";
import type { RaceActivityWithRaw } from "@/lib/training/progress-v5";
import { sanitizeObservedHeartRate } from "@/lib/training/zones";
import type { SessionType } from "@/types/training";

export interface SessionLogRpeItem {
  sessionId: string;
  rpe: number | null;
  feeling: string | null;
}

export interface WorkoutComparisonCandidate {
  activityId: string;
  dateIso: string;
  sessionId: string | null;
  sessionType: SessionType | "unmatched_run";
  categoryLabel: string;
  title: string;
  provider: string;
  sourceKind: "watch" | "manual";
  sourceLabel: string;
  distanceM: number;
  distanceKm: number;
  movingTimeS: number;
  durationLabel: string;
  paceSecPerKm: number;
  paceLabel: string;
  avgHr: number | null;
  rawAvgHr: number | null;
  hasAnomalousHr: boolean;
  maxHr: number | null;
  avgCadenceSpm: number | null;
  elevationM: number | null;
  rpe: number | null;
  aerobicDecouplingPct: number | null;
  telemetrySummary: ActivityTelemetrySummary | null;
}

export type ComparabilityLevel = "high" | "partial" | "different_category";

export interface SuggestedPartnerItem {
  activityId: string;
  title: string;
  dateIso: string;
  distanceKm: number;
  paceLabel: string;
  categoryLabel: string;
  comparabilityLevel: ComparabilityLevel;
  reason: string;
}

export interface WorkoutSplitComparisonRow {
  label: string;
  paceASecPerKm: number | null;
  paceBSecPerKm: number | null;
  paceALabel: string;
  paceBLabel: string;
  deltaPaceSec: number | null;
  hrA: number | null;
  hrB: number | null;
  deltaHr: number | null;
}

export interface WorkoutProgressionPoint {
  activityId: string;
  dateIso: string;
  title: string;
  distanceKm: number;
  paceSecPerKm: number;
  paceLabel: string;
  avgHr: number | null;
}

export interface TwoWorkoutComparisonResult {
  sessionA: WorkoutComparisonCandidate;
  sessionB: WorkoutComparisonCandidate;
  comparabilityLevel: ComparabilityLevel;
  comparabilityWarning: string | null;
  hrExclusionNote: string | null;
  deltaDistanceM: number;
  deltaDurationS: number;
  deltaPaceSecPerKm: number;
  deltaAvgHr: number | null;
  deltaMaxHr: number | null;
  deltaCadenceSpm: number | null;
  deltaElevationM: number | null;
  deltaRpe: number | null;
  efficiencyDeltaPct: number | null;
  efficiencySummary: string | null;
  conclusionText: string;
  lapModeLabel: string | null;
  splitRows: WorkoutSplitComparisonRow[];
  progressionPoints: WorkoutProgressionPoint[];
}

const MIN_COMPARABLE_PACE_SEC_KM = 150; // Reject impossible < 2:30/km GPS spikes

const WORKOUT_CATEGORY_LABELS: Record<SessionType | "unmatched_run", string> = {
  easy: "Lari Santai",
  long_run: "Long Run",
  tempo: "Lari Tempo",
  interval: "Interval",
  hill_strides: "Tanjakan & Kelincahan",
  recovery: "Pemulihan",
  race: "Lomba",
  cross_training: "Latihan Silang",
  strength: "Kekuatan",
  mobility: "Mobilitas",
  rest: "Istirahat",
  unmatched_run: "Lari Jam Tangan",
};

function resolveSourceKind(provider: string): "watch" | "manual" {
  return provider === "manual" ? "manual" : "watch";
}

function resolveProviderLabel(provider: string): string {
  if (provider === "manual") return "Catat Manual";
  if (provider === "intervals_icu") return "Intervals.icu / Jam Tangan";
  if (provider === "strava") return "Strava";
  if (
    provider === "fit_file" ||
    provider === "gpx_file" ||
    provider === "tcx_file"
  ) {
    return "Impor File Jam Tangan";
  }
  return "Jam Tangan";
}

/**
 * Normalizes running activities for FR-61 manual two-session comparison,
 * keeping provider provenance and flagging missing/anomalous HR safely.
 */
export function buildComparableWorkoutCandidates(options: {
  activities: RaceActivityWithRaw[];
  sessions: DbSessionRow[];
  logs: SessionLogRpeItem[];
  timezone?: string;
}): WorkoutComparisonCandidate[] {
  const tz = options.timezone ?? "Asia/Jakarta";
  const sessionMap = new Map(options.sessions.map((s) => [s.id, s]));
  const logRpeBySession = new Map<string, number>();
  for (const log of options.logs) {
    if (log.rpe !== null && !logRpeBySession.has(log.sessionId)) {
      logRpeBySession.set(log.sessionId, log.rpe);
    }
  }

  const seenDayDistanceKey = new Set<string>();
  const sorted = [...options.activities].sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt),
  );

  const candidates: WorkoutComparisonCandidate[] = [];

  for (const act of sorted) {
    if (act.distanceM < 500 || act.movingTimeS < 120) continue;
    if (act.telemetrySummary?.hasImpossiblePaceSpike) continue;

    const paceSecPerKm = Math.round(act.movingTimeS / (act.distanceM / 1000));
    if (paceSecPerKm < MIN_COMPARABLE_PACE_SEC_KM) continue;

    const matchedSession = act.matchedSessionId
      ? sessionMap.get(act.matchedSessionId)
      : undefined;
    if (matchedSession && !isRunningSessionType(matchedSession.type)) {
      continue;
    }

    const dateIso = formatTimestampDateInTimezone(act.startedAt, tz);
    // Avoid showing duplicate watch+manual entries for the exact same run on the same date
    const dedupeBucket = Math.round(act.distanceM / 200);
    const dedupeKey = `${dateIso}:${dedupeBucket}:${act.matchedSessionId ?? "free"}`;
    if (seenDayDistanceKey.has(dedupeKey)) {
      continue;
    }
    seenDayDistanceKey.add(dedupeKey);

    const sanitizedHr = sanitizeObservedHeartRate(act.avgHr);
    const hasAnomalousHr =
      act.avgHr !== null && act.avgHr !== undefined && sanitizedHr === null;

    const rawMaxHr = act.telemetrySummary?.maxHr ?? null;
    const sanitizedMaxHr = sanitizeObservedHeartRate(rawMaxHr);
    const avgCadenceRaw = act.telemetrySummary?.avgCadenceSpm ?? null;
    const avgCadenceSpm =
      typeof avgCadenceRaw === "number" &&
      avgCadenceRaw >= 100 &&
      avgCadenceRaw <= 240
        ? Math.round(avgCadenceRaw)
        : null;

    const sessionType: SessionType | "unmatched_run" =
      matchedSession?.type ?? (act.isRaceFlag ? "race" : "unmatched_run");

    const categoryLabel = WORKOUT_CATEGORY_LABELS[sessionType];
    const title =
      act.raceName ?? matchedSession?.title ?? `${categoryLabel} (${dateIso})`;

    candidates.push({
      activityId: act.id,
      dateIso,
      sessionId: matchedSession?.id ?? null,
      sessionType,
      categoryLabel,
      title,
      provider: act.provider,
      sourceKind: resolveSourceKind(act.provider),
      sourceLabel: resolveProviderLabel(act.provider),
      distanceM: act.distanceM,
      distanceKm: Math.round((act.distanceM / 1000) * 100) / 100,
      movingTimeS: act.movingTimeS,
      durationLabel: formatTimeHmsId(act.movingTimeS),
      paceSecPerKm,
      paceLabel: formatPaceSecPerKmId(paceSecPerKm),
      avgHr: sanitizedHr,
      rawAvgHr: act.avgHr ?? null,
      hasAnomalousHr,
      maxHr: sanitizedMaxHr,
      avgCadenceSpm,
      elevationM:
        typeof act.elevationM === "number" && act.elevationM >= 0
          ? Math.round(act.elevationM)
          : null,
      rpe: matchedSession
        ? (logRpeBySession.get(matchedSession.id) ?? null)
        : null,
      aerobicDecouplingPct: act.aerobicDecouplingPct,
      telemetrySummary: act.telemetrySummary ?? null,
    });
  }

  return candidates;
}

function classifyComparability(
  a: WorkoutComparisonCandidate,
  b: WorkoutComparisonCandidate,
): { level: ComparabilityLevel; reason: string } {
  const bothSpecificTypes =
    a.sessionType !== "unmatched_run" && b.sessionType !== "unmatched_run";

  if (bothSpecificTypes && a.sessionType !== b.sessionType) {
    return {
      level: "different_category",
      reason: `Kategori berbeda (${a.categoryLabel} vs ${b.categoryLabel}) — tidak bisa dianggap setara secara langsung.`,
    };
  }

  if (a.sessionType !== b.sessionType) {
    return {
      level: "different_category",
      reason: `Salah satu sesi belum terpasang pada kategori latihan yang sama (${a.categoryLabel} vs ${b.categoryLabel}).`,
    };
  }

  const maxDist = Math.max(a.distanceM, b.distanceM);
  const distDiffPct =
    maxDist > 0 ? Math.abs(a.distanceM - b.distanceM) / maxDist : 0;
  const maxDur = Math.max(a.movingTimeS, b.movingTimeS);
  const durDiffPct =
    maxDur > 0 ? Math.abs(a.movingTimeS - b.movingTimeS) / maxDur : 0;

  if (distDiffPct > 0.35 || durDiffPct > 0.35) {
    return {
      level: "partial",
      reason: "Kategori sama, tetapi selisih jarak atau durasi > 35%.",
    };
  }

  return {
    level: "high",
    reason: "Kategori dan durasi/jarak sebanding.",
  };
}

/**
 * Suggests comparable partner runs for a chosen reference run without treating
 * mere distance similarity across different workout types as equivalent.
 */
export function suggestComparablePartners(
  referenceId: string,
  candidates: WorkoutComparisonCandidate[],
  limit = 6,
): SuggestedPartnerItem[] {
  const ref = candidates.find((c) => c.activityId === referenceId);
  if (!ref) return [];

  const rankScore = (level: ComparabilityLevel) =>
    level === "high" ? 0 : level === "partial" ? 1 : 2;

  return candidates
    .filter((c) => c.activityId !== referenceId)
    .map((c) => {
      const { level, reason } = classifyComparability(ref, c);
      const distGap = Math.abs(c.distanceM - ref.distanceM);
      return {
        item: {
          activityId: c.activityId,
          title: c.title,
          dateIso: c.dateIso,
          distanceKm: c.distanceKm,
          paceLabel: c.paceLabel,
          categoryLabel: c.categoryLabel,
          comparabilityLevel: level,
          reason,
        },
        rank: rankScore(level),
        distGap,
      };
    })
    .sort((x, y) => {
      if (x.rank !== y.rank) return x.rank - y.rank;
      if (x.distGap !== y.distGap) return x.distGap - y.distGap;
      return y.item.dateIso.localeCompare(x.item.dateIso);
    })
    .slice(0, limit)
    .map((entry) => entry.item);
}

function buildSplitComparisonRows(
  a: WorkoutComparisonCandidate,
  b: WorkoutComparisonCandidate,
): { lapModeLabel: string | null; splitRows: WorkoutSplitComparisonRow[] } {
  const kmA = a.telemetrySummary?.kmSplits ?? [];
  const kmB = b.telemetrySummary?.kmSplits ?? [];
  if (kmA.length > 0 || kmB.length > 0) {
    const count = Math.min(25, Math.max(kmA.length, kmB.length));
    const rows: WorkoutSplitComparisonRow[] = [];
    for (let i = 0; i < count; i += 1) {
      const sa = kmA[i] ?? null;
      const sb = kmB[i] ?? null;
      const pA =
        sa && sa.paceSecPerKm >= MIN_COMPARABLE_PACE_SEC_KM
          ? sa.paceSecPerKm
          : null;
      const pB =
        sb && sb.paceSecPerKm >= MIN_COMPARABLE_PACE_SEC_KM
          ? sb.paceSecPerKm
          : null;
      const hA = sanitizeObservedHeartRate(sa?.avgHr ?? null);
      const hB = sanitizeObservedHeartRate(sb?.avgHr ?? null);
      rows.push({
        label: sa?.kmLabel ?? sb?.kmLabel ?? `Km ${i + 1}`,
        paceASecPerKm: pA,
        paceBSecPerKm: pB,
        paceALabel: pA !== null ? formatPaceSecPerKmId(pA) : "—",
        paceBLabel: pB !== null ? formatPaceSecPerKmId(pB) : "—",
        deltaPaceSec: pA !== null && pB !== null ? pB - pA : null,
        hrA: hA,
        hrB: hB,
        deltaHr: hA !== null && hB !== null ? hB - hA : null,
      });
    }
    return { lapModeLabel: "Per Kilometer", splitRows: rows };
  }

  const lapsA = a.telemetrySummary?.laps ?? [];
  const lapsB = b.telemetrySummary?.laps ?? [];
  if (lapsA.length > 0 || lapsB.length > 0) {
    const count = Math.min(25, Math.max(lapsA.length, lapsB.length));
    const rows: WorkoutSplitComparisonRow[] = [];
    for (let i = 0; i < count; i += 1) {
      const la = lapsA[i] ?? null;
      const lb = lapsB[i] ?? null;
      const pA =
        la && la.paceSecPerKm >= MIN_COMPARABLE_PACE_SEC_KM
          ? la.paceSecPerKm
          : null;
      const pB =
        lb && lb.paceSecPerKm >= MIN_COMPARABLE_PACE_SEC_KM
          ? lb.paceSecPerKm
          : null;
      const hA = sanitizeObservedHeartRate(la?.avgHr ?? null);
      const hB = sanitizeObservedHeartRate(lb?.avgHr ?? null);
      rows.push({
        label: `Lap ${i + 1}`,
        paceASecPerKm: pA,
        paceBSecPerKm: pB,
        paceALabel: pA !== null ? formatPaceSecPerKmId(pA) : "—",
        paceBLabel: pB !== null ? formatPaceSecPerKmId(pB) : "—",
        deltaPaceSec: pA !== null && pB !== null ? pB - pA : null,
        hrA: hA,
        hrB: hB,
        deltaHr: hA !== null && hB !== null ? hB - hA : null,
      });
    }
    return { lapModeLabel: "Per Lap Jam Tangan", splitRows: rows };
  }

  const fiveA = a.telemetrySummary?.fiveKmSplits ?? [];
  const fiveB = b.telemetrySummary?.fiveKmSplits ?? [];
  if (fiveA.length > 0 || fiveB.length > 0) {
    const count = Math.min(12, Math.max(fiveA.length, fiveB.length));
    const rows: WorkoutSplitComparisonRow[] = [];
    for (let i = 0; i < count; i += 1) {
      const sa = fiveA[i] ?? null;
      const sb = fiveB[i] ?? null;
      const pA =
        sa && sa.paceSecPerKm >= MIN_COMPARABLE_PACE_SEC_KM
          ? sa.paceSecPerKm
          : null;
      const pB =
        sb && sb.paceSecPerKm >= MIN_COMPARABLE_PACE_SEC_KM
          ? sb.paceSecPerKm
          : null;
      rows.push({
        label: sa?.kmLabel ?? sb?.kmLabel ?? `Split ${i + 1}`,
        paceASecPerKm: pA,
        paceBSecPerKm: pB,
        paceALabel: pA !== null ? formatPaceSecPerKmId(pA) : "—",
        paceBLabel: pB !== null ? formatPaceSecPerKmId(pB) : "—",
        deltaPaceSec: pA !== null && pB !== null ? pB - pA : null,
        hrA: null,
        hrB: null,
        deltaHr: null,
      });
    }
    return { lapModeLabel: "Per 5 km", splitRows: rows };
  }

  return { lapModeLabel: null, splitRows: [] };
}

/**
 * FR-61: Compares two chosen workout runs (ordered chronologically inside conclusion
 * as Baseline = older run -> Target = newer run when dates differ).
 */
export function compareTwoWorkouts(options: {
  sessionA: WorkoutComparisonCandidate;
  sessionB: WorkoutComparisonCandidate;
  allCandidates: WorkoutComparisonCandidate[];
}): TwoWorkoutComparisonResult {
  // Always orient baseline -> newer when dates differ so progression reads naturally
  const cmp = diffDaysIso(options.sessionA.dateIso, options.sessionB.dateIso);
  const [older, newer] =
    cmp >= 0
      ? [options.sessionA, options.sessionB]
      : [options.sessionB, options.sessionA];

  const { level, reason } = classifyComparability(older, newer);
  const comparabilityWarning =
    level === "different_category" || level === "partial" ? reason : null;

  let hrExclusionNote: string | null = null;
  if (older.hasAnomalousHr || newer.hasAnomalousHr) {
    hrExclusionNote =
      "Bacaan Heart Rate di luar batas wajar (anomali sensor) terdeteksi pada salah satu sesi dan dikecualikan dari perbandingan HR.";
  } else if (older.avgHr === null || newer.avgHr === null) {
    hrExclusionNote =
      "Salah satu atau kedua sesi tidak memiliki rekaman Heart Rate yang valid, sehingga efisiensi detak jantung tidak dapat dihitung.";
  }

  const deltaDistanceM = newer.distanceM - older.distanceM;
  const deltaDurationS = newer.movingTimeS - older.movingTimeS;
  // Negative means newer run has lower sec/km -> faster pace
  const deltaPaceSecPerKm = newer.paceSecPerKm - older.paceSecPerKm;
  const deltaAvgHr =
    older.avgHr !== null && newer.avgHr !== null
      ? newer.avgHr - older.avgHr
      : null;
  const deltaMaxHr =
    older.maxHr !== null && newer.maxHr !== null
      ? newer.maxHr - older.maxHr
      : null;
  const deltaCadenceSpm =
    older.avgCadenceSpm !== null && newer.avgCadenceSpm !== null
      ? newer.avgCadenceSpm - older.avgCadenceSpm
      : null;
  const deltaElevationM =
    older.elevationM !== null && newer.elevationM !== null
      ? newer.elevationM - older.elevationM
      : null;
  const deltaRpe =
    older.rpe !== null && newer.rpe !== null ? newer.rpe - older.rpe : null;

  // Aerobic efficiency proxy: speed (m/min) per bpm -> higher = more efficient
  let efficiencyDeltaPct: number | null = null;
  let efficiencySummary: string | null = null;
  if (
    level !== "different_category" &&
    older.avgHr !== null &&
    newer.avgHr !== null &&
    older.avgHr > 0 &&
    newer.avgHr > 0
  ) {
    const speedOlder = older.distanceM / (older.movingTimeS / 60);
    const speedNewer = newer.distanceM / (newer.movingTimeS / 60);
    const efOlder = speedOlder / older.avgHr;
    const efNewer = speedNewer / newer.avgHr;
    if (efOlder > 0) {
      efficiencyDeltaPct =
        Math.round(((efNewer - efOlder) / efOlder) * 1000) / 10;
      if (efficiencyDeltaPct >= 2) {
        efficiencySummary = `Efisiensi aerobik meningkat +${efficiencyDeltaPct}% (lebih cepat per detak jantung dibanding sesi pembanding).`;
      } else if (efficiencyDeltaPct <= -2) {
        efficiencySummary = `Efisiensi aerobik lebih rendah ${efficiencyDeltaPct}% (detak jantung lebih tinggi untuk kecepatan serupa — perhatikan pemulihan dan suhu).`;
      } else {
        efficiencySummary =
          "Efisiensi aerobik relatif stabil dibanding sesi pembanding.";
      }
    }
  }

  let conclusionText: string;
  if (level === "different_category") {
    conclusionText = `${reason} Pilih sesi dengan kategori yang sama (mis. sama-sama ${older.categoryLabel}) untuk melihat tren perkembangan yang akurat.`;
  } else {
    const parts: string[] = [];
    if (deltaPaceSecPerKm <= -3) {
      parts.push(
        `Average Pace lebih cepat ${Math.abs(deltaPaceSecPerKm)} detik/km (${older.paceLabel} ke ${newer.paceLabel}).`,
      );
    } else if (deltaPaceSecPerKm >= 3) {
      parts.push(
        `Average Pace lebih lambat ${deltaPaceSecPerKm} detik/km (${older.paceLabel} ke ${newer.paceLabel}).`,
      );
    } else {
      parts.push(`Average Pace setara (${newer.paceLabel}).`);
    }

    if (deltaAvgHr !== null) {
      if (deltaAvgHr <= -3) {
        parts.push(
          `Average Heart Rate turun ${Math.abs(deltaAvgHr)} bpm (${older.avgHr} ke ${newer.avgHr} bpm).`,
        );
      } else if (deltaAvgHr >= 3) {
        parts.push(
          `Average Heart Rate naik +${deltaAvgHr} bpm (${older.avgHr} ke ${newer.avgHr} bpm).`,
        );
      } else {
        parts.push(`Average Heart Rate stabil (${newer.avgHr} bpm).`);
      }
    }

    if (older.sourceKind !== newer.sourceKind) {
      parts.push(
        `Catatan: perbandingan menggabungkan rekaman ${older.sourceLabel} dan ${newer.sourceLabel}.`,
      );
    }

    if (efficiencySummary) {
      parts.push(efficiencySummary);
    }
    conclusionText = parts.join(" ");
  }

  const { lapModeLabel, splitRows } = buildSplitComparisonRows(older, newer);

  // Progression series across all runs of the newer session's category (chronological)
  const progressionPoints: WorkoutProgressionPoint[] = options.allCandidates
    .filter((c) => c.sessionType === newer.sessionType)
    .sort((x, y) => x.dateIso.localeCompare(y.dateIso))
    .slice(-10)
    .map((c) => ({
      activityId: c.activityId,
      dateIso: c.dateIso,
      title: c.title,
      distanceKm: c.distanceKm,
      paceSecPerKm: c.paceSecPerKm,
      paceLabel: c.paceLabel,
      avgHr: c.avgHr,
    }));

  return {
    sessionA: older,
    sessionB: newer,
    comparabilityLevel: level,
    comparabilityWarning,
    hrExclusionNote,
    deltaDistanceM,
    deltaDurationS,
    deltaPaceSecPerKm,
    deltaAvgHr,
    deltaMaxHr,
    deltaCadenceSpm,
    deltaElevationM,
    deltaRpe,
    efficiencyDeltaPct,
    efficiencySummary,
    conclusionText,
    lapModeLabel,
    splitRows,
    progressionPoints,
  };
}
