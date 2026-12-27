import { formatIsoDateShortId } from "@/lib/i18n/training-ui";
import type {
  DbPlanWeekRow,
  DbSessionLogSummary,
  DbSessionRow,
} from "@/lib/training/dashboard";
import { isRunningSessionType } from "@/lib/training/dashboard";
import {
  addDaysIso,
  diffDaysIso,
  formatTimestampDateInTimezone,
  getDayOfWeekIso,
  getMondayOfWeekIso,
} from "@/lib/training/date";
import {
  adjustPaceForTropicalWeather,
  calculateVdot,
  computeHeartRateZones,
  predictRaceTimeRange,
  resolveTrainingZones,
  sanitizeObservedHeartRate,
} from "@/lib/training/zones";
import type {
  CustomHeartRateZones,
  HeartRateRange,
  RacePrediction,
  RaceSurface,
  SessionType,
  TrainingPhase,
} from "@/types/training";

export interface ProgressActivityInput {
  id: string;
  provider: string;
  matchedSessionId: string | null;
  startedAt: string; // ISO
  distanceM: number;
  movingTimeS: number;
  avgHr: number | null;
  elevationM?: number | null;
  trimp: number | null;
  aerobicDecouplingPct: number | null;
}

export interface WeeklyVolumePoint {
  weekIndex: number;
  phase: TrainingPhase;
  isCutback: boolean;
  plannedKm: number;
  actualKm: number;
  adherencePct: number;
  label?: string;
  isHistorical?: boolean;
}

export interface EasyEfficiencyPoint {
  date: string;
  title: string;
  provider: string;
  distanceKm: number;
  paceSecPerKm: number;
  gapSecPerKm: number | null;
  avgHr: number | null;
  efficiencyFactor: number | null; // meters/min per bpm
}

export interface BanisterLoadPoint {
  date: string;
  dailyLoad: number;
  ctl: number; // 42-day Chronic Training Load (Fitness)
  atl: number; // 7-day Acute Training Load (Fatigue)
  tsb: number; // Training Stress Balance (Form = CTL - ATL)
}

export interface BanisterFitnessSnapshot {
  series: BanisterLoadPoint[];
  currentCtl: number;
  currentAtl: number;
  currentTsb: number;
  formState: "fresh" | "optimal" | "fatigued";
  formLabel: string;
  summary: string;
}

export interface ConsistencyWeekPoint {
  weekIndex: number;
  completedCount: number;
  totalActiveCount: number;
  totalKm?: number;
  pct: number;
  tier: "high" | "mid" | "low" | "upcoming";
}

export interface HrZoneDistributionItem {
  zoneNumber: 1 | 2 | 3 | 4 | 5;
  label: string;
  minBpm: number;
  maxBpm: number;
  minutes: number;
  runsCount: number;
  pct: number;
}

export interface EstimatedVo2maxSummary {
  value: number | null;
  category: string;
  summary: string;
}

export interface SessionAutoReview {
  mainQuestion: string;
  verdict: "on_target" | "easy_drift" | "zone_exceeded" | "incomplete";
  verdictBadge: string;
  qualityVerdict: "Sangat Baik" | "Baik" | "Cukup Baik" | "Perlu Penyesuaian";
  qualitySummary: string;
  highlights: string[];
  plannedVsActualText: string;
  driftNote: string | null;
  weatherNote: string | null;
  recommendation: string;
}

export interface WeeklyCoachDigest {
  weekIndex: number;
  achievement: string;
  focusImprovement: string;
  nextWeekPreview: string;
  isSunday: boolean;
  showEvaluationBadge: boolean;
}

export type EasyTrendVerdict =
  "improving" | "steady" | "declining" | "insufficient";

export interface ProgressSignalTile {
  id: "volume" | "efficiency" | "endurance" | "readiness";
  label: string;
  value: string;
  deltaText: string;
  direction: "up" | "down" | "neutral";
  tone: "positive" | "warning" | "neutral";
}

export interface ProgressOverallVerdict {
  status: "improving" | "steady" | "recovering" | "starting";
  badgeLabel: string;
  headline: string;
  explanation: string;
  ctlDelta28d: number;
  volume4wKm: number;
  prevVolume4wKm: number;
  volumeDeltaPct: number | null;
  signals: ProgressSignalTile[];
}

export interface ProgressBundle {
  hasActivePlan: boolean;
  overallVerdict: ProgressOverallVerdict;
  weeklyVolume: WeeklyVolumePoint[];
  volumeSummary: string;
  easyTrend: EasyEfficiencyPoint[];
  easyTrendSummary: string;
  easyTrendVerdict: EasyTrendVerdict;
  easyTrendVerdictLabel: string;
  banister: BanisterFitnessSnapshot;
  consistency: ConsistencyWeekPoint[];
  consistencyPctOverall: number;
  consistencySummary: string;
  predictions: Array<RacePrediction & { label: string }>;
  predictionsDisabledReason: string | null;
  predictionSummary: string;
  hrZoneDistribution: HrZoneDistributionItem[];
  hrZoneSummary: string;
  estimatedVo2max: EstimatedVo2maxSummary;
  weeklyDigest: WeeklyCoachDigest;
  totalActivitiesSynced: number;
  totalRunKm: number;
}

/**
 * Approximates Grade-Adjusted Pace (GAP) in seconds per kilometer using
 * metabolic uphill energy cost scaling (~3.3% equivalent distance per 1% grade).
 */
export function computeGradeAdjustedPaceSecPerKm(options: {
  distanceM: number;
  movingTimeS: number;
  elevationM?: number | null;
}): number | null {
  if (options.distanceM < 300 || options.movingTimeS <= 0) return null;
  const elev = options.elevationM ?? 0;
  if (elev <= 0) {
    return Math.round(options.movingTimeS / (options.distanceM / 1000));
  }
  const avgGrade = Math.min(0.2, elev / options.distanceM);
  const equivalentKm = (options.distanceM / 1000) * (1 + avgGrade * 3.3);
  return Math.round(options.movingTimeS / equivalentKm);
}

export function formatPaceSecPerKmId(secPerKm: number): string {
  const rounded = Math.max(0, Math.round(secPerKm));
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, "0")}/km`;
}

export function formatTimeHmsId(totalSec: number): string {
  const rounded = Math.max(1, Math.round(totalSec));
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function computeWeeklyVolumeSeries(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  activities?: ProgressActivityInput[];
  todayIso: string;
  timezone?: string;
}): { series: WeeklyVolumePoint[]; summary: string } {
  const {
    weeks,
    sessions,
    logs,
    activities = [],
    todayIso,
    timezone = "Asia/Jakarta",
  } = options;
  if (weeks.length === 0) {
    if (activities.length === 0) {
      return {
        series: [],
        summary:
          "Belum ada latihan aktif. Buat rencana lari untuk mulai melihat perkembangan jarak mingguan.",
      };
    }

    // Group synced smartwatch activities into 8 calendar Monday–Sunday weeks (matching Strava)
    const currentMonday = getMondayOfWeekIso(todayIso);
    const oldestMonday = addDaysIso(currentMonday, -7 * 7);
    const bucketKm = new Array<number>(8).fill(0);
    for (const act of activities) {
      const actIso = formatTimestampDateInTimezone(act.startedAt, timezone);
      if (actIso > todayIso) continue;
      const daysSinceOldestMonday = diffDaysIso(oldestMonday, actIso);
      if (daysSinceOldestMonday < 0) continue;
      const idx = Math.floor(daysSinceOldestMonday / 7);
      if (idx >= 0 && idx < 8) {
        bucketKm[idx] = (bucketKm[idx] ?? 0) + act.distanceM / 1000;
      }
    }

    const series: WeeklyVolumePoint[] = bucketKm.map((km, idx) => {
      const weekMonday = addDaysIso(oldestMonday, idx * 7);
      return {
        weekIndex: idx + 1,
        phase: "base",
        isCutback: false,
        plannedKm: 0,
        actualKm: Math.round(km * 10) / 10,
        adherencePct: 0,
        label: formatIsoDateShortId(weekMonday),
        isHistorical: true,
      };
    });
    const totalActual =
      Math.round(series.reduce((sum, p) => sum + p.actualKm, 0) * 10) / 10;

    return {
      series,
      summary: `Total jarak lari ${totalActual.toFixed(1).replace(".", ",")} km tercatat dalam 8 minggu terakhir. Buat rencana lari jika ingin melihat perbandingan dengan target mingguan.`,
    };
  }

  const logBySession = new Map<string, DbSessionLogSummary>();
  for (const log of logs) {
    logBySession.set(log.sessionId, log);
  }

  const orderedWeeks = [...weeks]
    .sort((a, b) => a.weekIndex - b.weekIndex)
    .slice(0, 12);

  const completedSessionIds = new Set(
    sessions.filter((s) => s.status === "completed").map((s) => s.id),
  );
  const basePlanMonday = sessions[0]
    ? getMondayOfWeekIso(sessions[0].date)
    : getMondayOfWeekIso(todayIso);

  const series: WeeklyVolumePoint[] = [];
  for (const w of orderedWeeks) {
    const weekSessions = sessions.filter((s) => s.planWeekId === w.id);
    const earliest = weekSessions[0]?.date ?? todayIso;
    if (earliest > todayIso && series.length >= 1) {
      break;
    }

    const weekMonday = weekSessions[0]
      ? getMondayOfWeekIso(weekSessions[0].date)
      : addDaysIso(basePlanMonday, (w.weekIndex - 1) * 7);
    const weekSunday = addDaysIso(weekMonday, 6);

    let actualM = 0;
    for (const s of weekSessions) {
      if (!isRunningSessionType(s.type) || s.status !== "completed") continue;
      const log = logBySession.get(s.id);
      actualM += log?.actualDistanceM ?? s.plannedDistanceM ?? 0;
    }
    // Include synced watch runs within the same Monday–Sunday week (matching Strava)
    for (const act of activities) {
      if (
        act.matchedSessionId &&
        completedSessionIds.has(act.matchedSessionId)
      ) {
        continue;
      }
      const actIso = formatTimestampDateInTimezone(act.startedAt, timezone);
      if (actIso >= weekMonday && actIso <= weekSunday) {
        actualM += act.distanceM;
      }
    }

    const plannedKm = Math.round(w.targetKm * 10) / 10;
    const actualKm = Math.round((actualM / 1000) * 10) / 10;
    const adherencePct =
      plannedKm > 0
        ? Math.min(150, Math.round((actualKm / plannedKm) * 100))
        : 0;

    series.push({
      weekIndex: w.weekIndex,
      phase: w.phase,
      isCutback: w.isCutback,
      plannedKm,
      actualKm,
      adherencePct,
      label: `M${w.weekIndex}`,
      isHistorical: false,
    });
  }

  // When a plan was recently started and watch history exists, prepend pre-plan Monday–Sunday weeks
  const historicalPoints: WeeklyVolumePoint[] = [];
  if (activities.length > 0 && series.length < 8) {
    const maxHistorical = 8 - series.length;
    const rawHistorical: WeeklyVolumePoint[] = [];
    for (let offset = maxHistorical; offset >= 1; offset--) {
      const weekMonday = addDaysIso(basePlanMonday, -offset * 7);
      const weekSunday = addDaysIso(weekMonday, 6);
      let weekM = 0;
      for (const act of activities) {
        const actIso = formatTimestampDateInTimezone(act.startedAt, timezone);
        if (actIso >= weekMonday && actIso <= weekSunday) {
          weekM += act.distanceM;
        }
      }
      rawHistorical.push({
        weekIndex: -offset,
        phase: "base",
        isCutback: false,
        plannedKm: 0,
        actualKm: Math.round((weekM / 1000) * 10) / 10,
        adherencePct: 0,
        label: formatIsoDateShortId(weekMonday),
        isHistorical: true,
      });
    }
    const firstNonZeroIdx = rawHistorical.findIndex((p) => p.actualKm > 0);
    if (firstNonZeroIdx >= 0) {
      historicalPoints.push(...rawHistorical.slice(firstNonZeroIdx));
    }
  }

  const combinedSeries = [...historicalPoints, ...series];
  const activeSeries = series.filter((p) => p.plannedKm > 0);
  const avgActual =
    activeSeries.length > 0
      ? Math.round(
          (activeSeries.reduce((sum, p) => sum + p.actualKm, 0) /
            activeSeries.length) *
            10,
        ) / 10
      : 0;
  const avgAdherence =
    activeSeries.length > 0
      ? Math.round(
          activeSeries.reduce((sum, p) => sum + p.adherencePct, 0) /
            activeSeries.length,
        )
      : 0;

  let summary =
    "Selesaikan sesi lari minggu ini atau sinkronkan jam tangan untuk mengisi grafik jarak lari Anda.";
  if (avgActual > 0) {
    summary = `Rata-rata jarak lari ${avgActual.toFixed(1).replace(".", ",")} km/minggu (${avgAdherence}% dari target).`;
  } else if (historicalPoints.length > 0) {
    const recent4Hist = historicalPoints.slice(-4);
    const histAvg =
      Math.round(
        (recent4Hist.reduce((sum, p) => sum + p.actualKm, 0) /
          recent4Hist.length) *
          10,
      ) / 10;
    summary = `Rata-rata riwayat ${recent4Hist.length} minggu terakhir sebelum rencana aktif: ${histAvg.toFixed(1).replace(".", ",")} km/minggu. Selesaikan sesi minggu ini untuk membandingkannya dengan target baru.`;
  }

  return { series: combinedSeries, summary };
}

export function computeEasyPaceHrTrend(options: {
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  activities: ProgressActivityInput[];
  hrMax?: number | null;
  easyHrMaxBpm?: number | null;
  timezone?: string;
}): {
  points: EasyEfficiencyPoint[];
  summary: string;
  verdict: EasyTrendVerdict;
  verdictLabel: string;
} {
  const {
    sessions,
    logs,
    activities,
    hrMax,
    easyHrMaxBpm,
    timezone = "Asia/Jakarta",
  } = options;

  const activityBySession = new Map<string, ProgressActivityInput>();
  for (const act of activities) {
    if (act.matchedSessionId && !activityBySession.has(act.matchedSessionId)) {
      activityBySession.set(act.matchedSessionId, act);
    }
  }

  const logBySession = new Map<string, DbSessionLogSummary>();
  for (const log of logs) {
    logBySession.set(log.sessionId, log);
  }

  const easyTypes = new Set(["easy", "recovery", "long_run"]);
  const points: EasyEfficiencyPoint[] = [];

  for (const s of sessions) {
    if (!easyTypes.has(s.type) || s.status !== "completed") continue;
    const act = activityBySession.get(s.id);
    const log = logBySession.get(s.id);

    const distM =
      act?.distanceM ?? log?.actualDistanceM ?? s.plannedDistanceM ?? 0;
    const durS =
      act?.movingTimeS ?? log?.actualDurationS ?? s.plannedDurationS ?? 0;
    if (distM < 1000 || durS < 180) continue;

    const paceSecPerKm = Math.round(durS / (distM / 1000));
    const gapSecPerKm = computeGradeAdjustedPaceSecPerKm({
      distanceM: distM,
      movingTimeS: durS,
      elevationM: act?.elevationM ?? null,
    });
    const avgHr = act?.avgHr ?? null;
    const metersPerMin = distM / (durS / 60);
    const efficiencyFactor =
      avgHr && avgHr > 40
        ? Math.round((metersPerMin / avgHr) * 100) / 100
        : null;

    points.push({
      date: s.date,
      title: s.title,
      provider: act?.provider ?? "manual",
      distanceKm: Math.round((distM / 1000) * 10) / 10,
      paceSecPerKm,
      gapSecPerKm,
      avgHr,
      efficiencyFactor,
    });
  }

  // Fallback: include unmatched easy/moderate watch activities (filtering high-HR races/intervals)
  if (points.length === 0 && activities.length > 0) {
    const sorted = [...activities]
      .filter((act) => act.distanceM >= 1000 && act.movingTimeS >= 180)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    const easyHrCap =
      easyHrMaxBpm && easyHrMaxBpm > 100
        ? easyHrMaxBpm + 14
        : hrMax && hrMax > 130
          ? Math.round(hrMax * 0.84)
          : 172;
    const easyFiltered = sorted.filter(
      (act) => act.avgHr === null || act.avgHr <= easyHrCap,
    );
    const sourceRuns = easyFiltered.length >= 2 ? easyFiltered : sorted;

    for (const act of sourceRuns.slice(-12)) {
      const paceSecPerKm = Math.round(act.movingTimeS / (act.distanceM / 1000));
      const gapSecPerKm = computeGradeAdjustedPaceSecPerKm({
        distanceM: act.distanceM,
        movingTimeS: act.movingTimeS,
        elevationM: act.elevationM ?? null,
      });
      const metersPerMin = act.distanceM / (act.movingTimeS / 60);
      points.push({
        date: formatTimestampDateInTimezone(act.startedAt, timezone),
        title: "Aktivitas Lari",
        provider: act.provider,
        distanceKm: Math.round((act.distanceM / 1000) * 10) / 10,
        paceSecPerKm,
        gapSecPerKm,
        avgHr: act.avgHr,
        efficiencyFactor:
          act.avgHr && act.avgHr > 40
            ? Math.round((metersPerMin / act.avgHr) * 100) / 100
            : null,
      });
    }
  }

  points.sort((a, b) => a.date.localeCompare(b.date));

  if (points.length === 0) {
    return {
      points: [],
      summary:
        "Belum ada catatan lari santai dengan data kecepatan dan detak jantung untuk ditampilkan.",
      verdict: "insufficient",
      verdictLabel: "Data Awal",
    };
  }

  if (points.length === 1) {
    const p = points[0];
    return {
      points,
      summary: `Catatan awal: kecepatan ${formatPaceSecPerKmId(p.paceSecPerKm)}${p.avgHr ? ` dengan detak jantung ${p.avgHr} denyut/menit` : ""}. Tambah minimal 2 lari lagi untuk melihat perkembangannya.`,
      verdict: "insufficient",
      verdictLabel: "Data Awal",
    };
  }

  const sliced = points.slice(-12);
  const first = sliced[0];
  const latest = sliced[sliced.length - 1];

  let paceDelta = first.paceSecPerKm - latest.paceSecPerKm;
  let hrDelta: number | null =
    first.avgHr && latest.avgHr ? first.avgHr - latest.avgHr : null;

  if (sliced.length >= 4) {
    const mid = Math.floor(sliced.length / 2);
    const early = sliced.slice(0, mid);
    const recent = sliced.slice(mid);
    const avgPace = (arr: EasyEfficiencyPoint[]) =>
      Math.round(arr.reduce((s, p) => s + p.paceSecPerKm, 0) / arr.length);
    const avgHrFn = (arr: EasyEfficiencyPoint[]) => {
      const valid = arr.filter((p) => p.avgHr !== null);
      if (valid.length === 0) return null;
      return Math.round(
        valid.reduce((s, p) => s + (p.avgHr ?? 0), 0) / valid.length,
      );
    };
    paceDelta = avgPace(early) - avgPace(recent);
    const earlyHr = avgHrFn(early);
    const recentHr = avgHrFn(recent);
    hrDelta = earlyHr !== null && recentHr !== null ? earlyHr - recentHr : null;
  }

  let verdict: EasyTrendVerdict = "steady";
  let verdictLabel = "Stabil";
  let summary = `Terakhir tercatat ${formatPaceSecPerKmId(latest.paceSecPerKm)}${latest.avgHr ? ` (${latest.avgHr} denyut/menit)` : ""} dibanding awal ${formatPaceSecPerKmId(first.paceSecPerKm)}.`;

  if (paceDelta > 3 && (hrDelta === null || hrDelta >= -2)) {
    verdict = "improving";
    verdictLabel = "Meningkat";
    summary = `Lari santai makin cepat dan enteng: kecepatan membaik ${paceDelta} detik/km${hrDelta && hrDelta > 0 ? ` dengan detak jantung lebih tenang (turun ${hrDelta} denyut/menit)` : ""}.`;
  } else if (hrDelta !== null && hrDelta >= 3 && paceDelta >= -5) {
    verdict = "improving";
    verdictLabel = "Meningkat";
    summary = `Jantung makin kuat dan hemat tenaga: detak jantung rata-rata turun ${hrDelta} denyut/menit pada kecepatan santai.`;
  } else if (
    (paceDelta < -10 && (hrDelta === null || hrDelta <= 0)) ||
    (hrDelta !== null && hrDelta <= -5 && paceDelta <= 0)
  ) {
    verdict = "declining";
    verdictLabel = "Perlu Perhatian";
    summary = `Detak jantung atau pace santai terasa sedikit lebih berat akhir-akhir ini (${formatPaceSecPerKmId(latest.paceSecPerKm)}${latest.avgHr ? `, ${latest.avgHr} denyut/menit` : ""}). Utamakan pemulihan dan jangan memaksakan kecepatan saat lari santai.`;
  }

  return { points: sliced, summary, verdict, verdictLabel };
}

/**
 * Pure Banister impulse-response model tracking 42-day Chronic Training Load (Fitness/CTL),
 * 7-day Acute Training Load (Fatigue/ATL), and Training Stress Balance (Form/TSB).
 */
export function computeBanisterFitnessSeries(options: {
  activities: ProgressActivityInput[];
  logs: DbSessionLogSummary[];
  sessions: DbSessionRow[];
  todayIso: string;
  timezone?: string;
}): BanisterFitnessSnapshot {
  const {
    activities,
    logs,
    sessions,
    todayIso,
    timezone = "Asia/Jakarta",
  } = options;
  const loadByDate = new Map<string, number>();

  const addLoad = (dateIso: string, load: number) => {
    if (!dateIso || load <= 0) return;
    loadByDate.set(dateIso, (loadByDate.get(dateIso) ?? 0) + load);
  };

  const matchedSessionIds = new Set<string>();
  for (const act of activities) {
    const dateIso = formatTimestampDateInTimezone(act.startedAt, timezone);
    const load =
      act.trimp !== null && act.trimp > 0
        ? Math.round(act.trimp)
        : Math.round((act.movingTimeS / 60) * 1.15);
    addLoad(dateIso, load);
    if (act.matchedSessionId) {
      matchedSessionIds.add(act.matchedSessionId);
    }
  }

  const sessionDateById = new Map<string, string>();
  for (const s of sessions) {
    sessionDateById.set(s.id, s.date);
  }

  for (const log of logs) {
    if (matchedSessionIds.has(log.sessionId)) continue;
    const dateIso = sessionDateById.get(log.sessionId);
    if (!dateIso) continue;
    const mins = (log.actualDurationS ?? 1800) / 60;
    const rpe = log.rpe ?? 5;
    addLoad(dateIso, Math.round(mins * rpe * 0.22));
  }

  const totalWarmupDays = 56;
  const startIso = addDaysIso(todayIso, -(totalWarmupDays - 1));
  let ctl = 0;
  let atl = 0;
  const allPoints: BanisterLoadPoint[] = [];

  for (let i = 0; i < totalWarmupDays; i++) {
    const dayIso = addDaysIso(startIso, i);
    const dailyLoad = loadByDate.get(dayIso) ?? 0;
    ctl = ctl + (dailyLoad - ctl) / 42;
    atl = atl + (dailyLoad - atl) / 7;
    const tsb = ctl - atl;
    allPoints.push({
      date: dayIso,
      dailyLoad: Math.round(dailyLoad),
      ctl: Math.round(ctl * 10) / 10,
      atl: Math.round(atl * 10) / 10,
      tsb: Math.round(tsb * 10) / 10,
    });
  }

  const latest = allPoints[allPoints.length - 1] ?? {
    ctl: 0,
    atl: 0,
    tsb: 0,
  };

  let formState: BanisterFitnessSnapshot["formState"] = "optimal";
  let formLabel = "Latihan Pas";
  let summary =
    "Porsi latihan dan waktu pulih Anda seimbang. Daya tahan perlahan naik tanpa membuat tubuh terlalu lelah.";

  if (loadByDate.size === 0) {
    summary =
      "Catat sesi lari atau hubungkan jam tangan untuk melihat kondisi kebugaran, rasa lelah, dan kesiapan tubuh Anda.";
  } else if (latest.tsb >= 5) {
    formState = "fresh";
    formLabel = "Bugar & Siap";
    summary =
      "Tubuh terasa segar dan pulih dengan baik. Kondisi ini ideal untuk latihan lebih cepat atau menghadapi hari lomba.";
  } else if (latest.tsb < -15) {
    formState = "fatigued";
    formLabel = "Perlu Istirahat";
    summary =
      "Minggu ini tubuh Anda menempuh beban lari yang cukup berat. Untuk lari berikutnya, pilih kecepatan santai atau istirahat sehari supaya otot pulih dan terhindar dari cedera.";
  }

  return {
    series: allPoints.slice(-28),
    currentCtl: latest.ctl,
    currentAtl: latest.atl,
    currentTsb: latest.tsb,
    formState,
    formLabel,
    summary,
  };
}

export function computeConsistencyMatrix(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  activities?: ProgressActivityInput[];
  todayIso: string;
  timezone?: string;
}): {
  points: ConsistencyWeekPoint[];
  overallPct: number;
  summary: string;
} {
  const {
    weeks,
    sessions,
    activities = [],
    todayIso,
    timezone = "Asia/Jakarta",
  } = options;
  const ordered = [...weeks]
    .sort((a, b) => a.weekIndex - b.weekIndex)
    .slice(0, 12);

  if (ordered.length === 0) {
    if (activities.length === 0) {
      return {
        points: [],
        overallPct: 0,
        summary:
          "Buat rencana lari untuk mulai memantau konsistensi latihan mingguan Anda.",
      };
    }

    const runCounts = new Array<number>(8).fill(0);
    const runKm = new Array<number>(8).fill(0);
    for (const act of activities) {
      const actIso = formatTimestampDateInTimezone(act.startedAt, timezone);
      const ageDays = diffDaysIso(actIso, todayIso);
      if (ageDays < 0 || ageDays >= 56) continue;
      const bucketFromEnd = Math.floor(ageDays / 7);
      const idx = 7 - bucketFromEnd;
      runCounts[idx] = (runCounts[idx] ?? 0) + 1;
      runKm[idx] = (runKm[idx] ?? 0) + act.distanceM / 1000;
    }

    const points: ConsistencyWeekPoint[] = runCounts.map((count, idx) => ({
      weekIndex: idx + 1,
      completedCount: count,
      totalActiveCount: count,
      totalKm: Math.round((runKm[idx] ?? 0) * 10) / 10,
      pct: count > 0 ? Math.min(100, Math.round((count / 3) * 100)) : 0,
      tier: count >= 2 ? "high" : count === 1 ? "mid" : "upcoming",
    }));

    const activeWeeks = runCounts.filter((count) => count > 0).length;
    const overallPct = Math.round((activeWeeks / 8) * 100);

    return {
      points,
      overallPct,
      summary: `Anda rutin berlari di ${activeWeeks} dari 8 minggu terakhir (${activities.length} total lari). Buat rencana lari jika ingin target jarak dan jadwal mingguan otomatis.`,
    };
  }

  let totalCompleted = 0;
  let totalElapsedActive = 0;

  const points: ConsistencyWeekPoint[] = ordered.map((w) => {
    const isRecoveryPaused = (s: DbSessionRow) =>
      s.status === "skipped" &&
      typeof s.purpose === "string" &&
      (s.purpose.startsWith("[Jeda Pemulihan]") ||
        s.purpose.toLowerCase().includes("jeda pemulihan karena"));

    const active = sessions.filter(
      (s) =>
        s.planWeekId === w.id &&
        s.type !== "rest" &&
        !isRecoveryPaused(s) &&
        !(w.isCutback && s.status === "skipped"),
    );
    const earliest = active[0]?.date ?? todayIso;
    const isFuture = earliest > todayIso;
    const completed = active.filter((s) => s.status === "completed").length;

    if (!isFuture) {
      const elapsedInWeek = active.filter(
        (s) => s.date <= todayIso || s.status === "completed",
      ).length;
      totalCompleted += completed;
      totalElapsedActive += Math.max(completed, elapsedInWeek);
    }

    const pct =
      active.length > 0 ? Math.round((completed / active.length) * 100) : 100;
    const tier: ConsistencyWeekPoint["tier"] = isFuture
      ? "upcoming"
      : pct >= 70
        ? "high"
        : pct >= 50
          ? "mid"
          : "low";

    return {
      weekIndex: w.weekIndex,
      completedCount: completed,
      totalActiveCount: active.length,
      pct,
      tier,
    };
  });

  const overallPct =
    totalElapsedActive > 0
      ? Math.min(100, Math.round((totalCompleted / totalElapsedActive) * 100))
      : 0;

  const summary =
    totalElapsedActive === 0
      ? "Konsistensi mingguan akan dihitung otomatis begitu sesi minggu pertama berjalan."
      : overallPct >= 70
        ? `Konsistensi Anda ${overallPct}% (${totalCompleted} dari ${totalElapsedActive} sesi selesai) — sudah memenuhi target aman minimal 70%.`
        : `Konsistensi Anda ${overallPct}% (${totalCompleted} dari ${totalElapsedActive} sesi selesai). Usahakan minimal 70% tanpa memaksa mengejar sesi yang terlewat.`;

  return { points, overallPct, summary };
}

export function computeHrZoneDistribution(options: {
  activities: ProgressActivityInput[];
  todayIso: string;
  timezone?: string;
  hrZones?: CustomHeartRateZones;
  hrMax?: number | null;
  hrRest?: number | null;
}): { items: HrZoneDistributionItem[]; summary: string } {
  const timezone = options.timezone ?? "Asia/Jakarta";
  const resolved =
    options.hrZones ??
    computeHeartRateZones({
      hrMax: options.hrMax ?? undefined,
      hrRest: options.hrRest ?? undefined,
    }).zones;

  const z1Max = Math.max(95, resolved.easy.minBpm - 1);
  const buckets = [
    {
      zoneNumber: 1 as const,
      label: "Zona 1 · Pemulihan",
      minBpm: 85,
      maxBpm: z1Max,
      minutes: 0,
      runsCount: 0,
    },
    {
      zoneNumber: 2 as const,
      label: "Zona 2 · Lari Santai",
      minBpm: resolved.easy.minBpm,
      maxBpm: resolved.easy.maxBpm,
      minutes: 0,
      runsCount: 0,
    },
    {
      zoneNumber: 3 as const,
      label: "Zona 3 · Lari Stabil",
      minBpm: resolved.marathon.minBpm,
      maxBpm: resolved.marathon.maxBpm,
      minutes: 0,
      runsCount: 0,
    },
    {
      zoneNumber: 4 as const,
      label: "Zona 4 · Lari Tempo",
      minBpm: resolved.threshold.minBpm,
      maxBpm: resolved.threshold.maxBpm,
      minutes: 0,
      runsCount: 0,
    },
    {
      zoneNumber: 5 as const,
      label: "Zona 5 · Lari Cepat",
      minBpm: resolved.interval.minBpm,
      maxBpm: resolved.interval.maxBpm,
      minutes: 0,
      runsCount: 0,
    },
  ];

  let totalMinutes = 0;
  let countedRuns = 0;

  for (const act of options.activities) {
    const actDate = formatTimestampDateInTimezone(act.startedAt, timezone);
    const ageDays = diffDaysIso(actDate, options.todayIso);
    if (ageDays < 0 || ageDays > 180) continue;

    const cleanHr = sanitizeObservedHeartRate(act.avgHr);
    if (cleanHr === null) continue;

    const mins = Math.max(1, Math.round(act.movingTimeS / 60));
    countedRuns += 1;
    totalMinutes += mins;

    const bucket =
      cleanHr <= z1Max
        ? buckets[0]!
        : cleanHr <= resolved.easy.maxBpm
          ? buckets[1]!
          : cleanHr <= resolved.marathon.maxBpm
            ? buckets[2]!
            : cleanHr <= resolved.threshold.maxBpm
              ? buckets[3]!
              : buckets[4]!;

    bucket.minutes += mins;
    bucket.runsCount += 1;
  }

  const items: HrZoneDistributionItem[] = buckets.map((b) => ({
    ...b,
    pct: totalMinutes > 0 ? Math.round((b.minutes / totalMinutes) * 100) : 0,
  }));

  if (countedRuns === 0) {
    return {
      items,
      summary:
        "Belum ada aktivitas lari dengan rekaman detak jantung dalam 180 hari terakhir.",
    };
  }

  const easyPct = (items[0]?.pct ?? 0) + (items[1]?.pct ?? 0);
  const summary =
    easyPct >= 70
      ? `Dalam 180 hari terakhir (${countedRuns} lari), ${easyPct}% waktumu berada di Zona 1–2 — fondasi aerobik sangat terjaga.`
      : `Dalam 180 hari terakhir (${countedRuns} lari), porsi Zona 1–2 baru ${easyPct}% — perbanyak lari santai di Zona 2 agar tidak cepat lelah.`;

  return { items, summary };
}

export function computeEstimatedVo2max(options: {
  vdot: number | null;
  recentRace?: { distanceM: number; timeS: number };
  activities: ProgressActivityInput[];
  todayIso: string;
  timezone?: string;
}): EstimatedVo2maxSummary {
  const timezone = options.timezone ?? "Asia/Jakarta";
  let rawScore: number | null =
    options.vdot && options.vdot >= 20 && options.vdot <= 85
      ? options.vdot
      : null;
  let sourceNote = "dari skor kebugaran rencanamu";

  if (rawScore === null && options.recentRace) {
    rawScore = calculateVdot(
      options.recentRace.distanceM,
      options.recentRace.timeS,
    );
    sourceNote = "dari hasil lomba/tes acuan";
  }

  if (rawScore === null) {
    const candidates = options.activities
      .filter((a) => {
        const ageDays = diffDaysIso(
          formatTimestampDateInTimezone(a.startedAt, timezone),
          options.todayIso,
        );
        return (
          ageDays >= 0 &&
          ageDays <= 180 &&
          a.distanceM >= 3_000 &&
          a.movingTimeS >= 600
        );
      })
      .map((a) => calculateVdot(a.distanceM, a.movingTimeS))
      .filter((v) => Number.isFinite(v) && v >= 20 && v <= 80)
      .sort((a, b) => b - a);

    if (candidates.length > 0) {
      rawScore = candidates[0]!;
      sourceNote = "estimasi awal dari lari terbaik 180 hari terakhir";
    }
  }

  if (rawScore === null) {
    return {
      value: null,
      category: "Belum Tersedia",
      summary:
        "Unggah atau sinkronkan lari minimal 3 km untuk menghitung perkiraan Kapasitas Aerobik (VO2max).",
    };
  }

  const rounded = Math.round(rawScore * 10) / 10;
  const category =
    rounded >= 52
      ? "Sangat Tinggi"
      : rounded >= 44
        ? "Bugar Baik"
        : rounded >= 35
          ? "Berkembang Solid"
          : "Fondasi Awal";

  return {
    value: rounded,
    category,
    summary: `Perkiraan Kapasitas Aerobik (VO2max) saat ini ${rounded.toFixed(1)} (${category}, ${sourceNote}). Angka ini naik bertahap seiring konsistensi lari Zona 2 dan sesi tempo terukur.`,
  };
}

export function buildSessionAutoReview(options: {
  sessionType: SessionType;
  plannedDistanceM: number | null;
  targetPaceLowS: number | null;
  targetPaceHighS: number | null;
  targetHr?: HeartRateRange | null;
  weatherContext?: { tempC: number; dewPointC: number } | null;
  activity: {
    distanceM: number;
    movingTimeS: number;
    avgHr: number | null;
    aerobicDecouplingPct?: number | null;
    telemetry?: {
      avgCadenceSpm?: number | null;
      maxHr?: number | null;
      hrZoneTimesSec?: number[] | null;
      laps?: Array<{
        distanceM: number;
        paceSecPerKm: number;
        avgHr?: number | null;
        type?: "work" | "recovery" | "other";
      }> | null;
    } | null;
  };
}): SessionAutoReview {
  const { sessionType, activity, targetHr, weatherContext } = options;
  const plannedKm = (options.plannedDistanceM ?? 0) / 1000;
  const actualKm = Math.round((activity.distanceM / 1000) * 10) / 10;
  const actualPaceSec =
    activity.distanceM >= 300 && activity.movingTimeS > 0
      ? Math.round(activity.movingTimeS / (activity.distanceM / 1000))
      : null;

  const cleanHr = sanitizeObservedHeartRate(activity.avgHr);
  const decoupling =
    typeof options.activity.aerobicDecouplingPct === "number" &&
    Number.isFinite(options.activity.aerobicDecouplingPct)
      ? Math.round(options.activity.aerobicDecouplingPct * 10) / 10
      : null;

  const isEasyLike =
    sessionType === "easy" ||
    sessionType === "long_run" ||
    sessionType === "recovery";

  const paceStr = actualPaceSec ? formatPaceSecPerKmId(actualPaceSec) : "—";
  const plannedVsActualText = `${actualKm.toFixed(1).replace(".", ",")} km aktual${
    plannedKm > 0
      ? ` (rencana ${plannedKm.toFixed(1).replace(".", ",")} km)`
      : ""
  } · rata-rata pace ${paceStr}${
    cleanHr ? ` · detak jantung ${cleanHr} denyut/menit` : ""
  }`;

  const telemetry = activity.telemetry ?? null;
  const zoneTimes = telemetry?.hrZoneTimesSec ?? [];
  const totalZoneSec = zoneTimes.reduce((sum, s) => sum + s, 0);
  const z12Pct =
    totalZoneSec > 0
      ? Math.round(
          (((zoneTimes[0] ?? 0) + (zoneTimes[1] ?? 0)) / totalZoneSec) * 100,
        )
      : null;
  const z4Pct =
    totalZoneSec > 0
      ? Math.round(((zoneTimes[3] ?? 0) / totalZoneSec) * 100)
      : null;
  const z5Pct =
    totalZoneSec > 0
      ? Math.round(((zoneTimes[4] ?? 0) / totalZoneSec) * 100)
      : null;

  const workLaps = (telemetry?.laps ?? []).filter(
    (l) => l.paceSecPerKm > 0 && l.type !== "recovery" && l.distanceM >= 200,
  );
  const avgWorkPaceSec =
    workLaps.length > 0
      ? Math.round(
          workLaps.reduce((sum, l) => sum + l.paceSecPerKm, 0) /
            workLaps.length,
        )
      : actualPaceSec;
  const workPaceSpreadSec =
    workLaps.length >= 2
      ? Math.max(...workLaps.map((l) => l.paceSecPerKm)) -
        Math.min(...workLaps.map((l) => l.paceSecPerKm))
      : null;

  const targetPaceLabel =
    options.targetPaceLowS && options.targetPaceHighS
      ? `${formatPaceSecPerKmId(options.targetPaceLowS).replace(" /km", "")}–${formatPaceSecPerKmId(options.targetPaceHighS)}`
      : null;

  const avgCadence = telemetry?.avgCadenceSpm ?? null;

  const buildEasyHighlights = (): string[] => {
    const items: string[] = [];
    if (z12Pct !== null) {
      items.push(
        `Zona aerobik (Zona 1–2): ${z12Pct}% dari total durasi lari${z12Pct >= 75 ? " (sangat stabil)" : z12Pct >= 55 ? " (cukup terjaga)" : " (banyak masuk zona sedang/keras)"}.`,
      );
    } else if (cleanHr && targetHr) {
      items.push(
        `Detak jantung rata-rata ${cleanHr} denyut/menit vs batas santai ${targetHr.minBpm}–${targetHr.maxBpm} denyut/menit.`,
      );
    }
    if (avgCadence) {
      items.push(
        `Cadence rata-rata ${avgCadence} spm${avgCadence >= 165 ? " (langkah efisien)" : " (bisa ditingkatkan perlahan dengan langkah lebih ringan)"}.`,
      );
    }
    if (plannedKm > 0) {
      items.push(
        `Volume terpenuhi ${actualKm.toFixed(1).replace(".", ",")} km dari rencana ${plannedKm.toFixed(1).replace(".", ",")} km.`,
      );
    }
    return items;
  };

  const driftHigh = decoupling !== null && decoupling > 5.0;
  const zoneHigh =
    targetHr != null && cleanHr !== null && cleanHr > targetHr.maxBpm;

  const tropicalAdj = weatherContext
    ? adjustPaceForTropicalWeather(
        weatherContext.tempC,
        weatherContext.dewPointC,
      )
    : null;
  const isTropicalHeat =
    tropicalAdj !== null && tropicalAdj.heatIndexSumF > 120;
  const weatherNote = isTropicalHeat
    ? `Kenaikan detak jantung wajar pada cuaca ini (${Math.round(weatherContext!.tempC)}°C, titik embun ${Math.round(weatherContext!.dewPointC)}°C).`
    : null;

  if (isEasyLike) {
    const mainQuestion =
      sessionType === "long_run"
        ? "Apakah Long Run-mu tetap santai dan terkendali?"
        : "Apakah Lari Santai-mu benar-benar santai?";

    // FR-46: In hot/humid tropical conditions (> 120 heat index), do not penalize as zone_exceeded
    if (isTropicalHeat && (zoneHigh || driftHigh)) {
      return {
        mainQuestion,
        verdict: "easy_drift",
        verdictBadge: "Detak Jantung Naik di Akhir",
        qualityVerdict: "Baik",
        qualitySummary:
          "Kualitas lari aerobik tetap baik — detak jantung naik wajar karena cuaca panas lembap, bukan karena lari terlalu memaksa.",
        highlights: buildEasyHighlights(),
        plannedVsActualText,
        driftNote:
          decoupling !== null
            ? `Pergeseran detak jantung paruh akhir ${decoupling}% di tengah kondisi hangat lembap.`
            : `Rata-rata ${cleanHr} denyut/menit terpantau sedikit naik akibat beban panas.`,
        weatherNote,
        recommendation:
          "Sesi tidak dianggap gagal zona karena faktor cuaca tropis. Pada cuaca serupa, utamakan rasa nyaman dan tambah hidrasi berkala.",
      };
    }

    if (zoneHigh && driftHigh) {
      return {
        mainQuestion,
        verdict: "zone_exceeded",
        verdictBadge: "Zona & Batas Terlewati",
        qualityVerdict: "Perlu Penyesuaian",
        qualitySummary:
          "Kualitas sesi santai belum ideal — intensitas terlalu tinggi sehingga tubuh bekerja di zona sedang/keras alih-alih membangun dasar aerobik ringan.",
        highlights: buildEasyHighlights(),
        plannedVsActualText,
        driftNote: `Detak jantung paruh akhir naik ${decoupling}% dan rata-rata melewati batas atas Zona ${targetHr!.zoneNumber} (${targetHr!.maxBpm} denyut/menit).`,
        weatherNote,
        recommendation:
          "Pada Lari Santai berikutnya, perlambat 15–25 detik/km sejak kilometer awal atau sisipkan jalan kaki 1 menit di tengah sesi panas.",
      };
    }

    if (zoneHigh) {
      return {
        mainQuestion,
        verdict: "zone_exceeded",
        verdictBadge: "Terlalu Cepat",
        qualityVerdict: "Perlu Penyesuaian",
        qualitySummary:
          "Pace terlalu cepat untuk hari santai — detak jantung rata-rata melewati batas Zona 2 sehingga pemulihan untuk sesi kualitas berikutnya bisa terganggu.",
        highlights: buildEasyHighlights(),
        plannedVsActualText,
        driftNote: `Rata-rata ${cleanHr} denyut/menit melewati batas atas santai (${targetHr!.maxBpm} denyut/menit).`,
        weatherNote,
        recommendation:
          "Turunkan ritme agar tetap di Zona 2 supaya sesi cepat minggu ini tidak terasa berat.",
      };
    }

    if (driftHigh) {
      return {
        mainQuestion,
        verdict: "easy_drift",
        verdictBadge: "Detak Jantung Naik di Akhir",
        qualityVerdict: "Cukup Baik",
        qualitySummary:
          "Kualitas lari cukup baik di paruh awal, namun detak jantung naik di paruh akhir yang menandakan kelelahan hidrasi atau panas.",
        highlights: buildEasyHighlights(),
        plannedVsActualText,
        driftNote: `Terdeteksi kenaikan detak jantung di paruh akhir lari (+${decoupling}%) meski rata-rata masih cukup aman.`,
        weatherNote,
        recommendation:
          "Jaga hidrasi dan pilih jam lari lebih sejuk bila melakukan durasi serupa.",
      };
    }

    return {
      mainQuestion,
      verdict: "on_target",
      verdictBadge: "Benar-Benar Santai",
      qualityVerdict: "Sangat Baik",
      qualitySummary:
        "Kualitas lari sangat baik — usaha terkendali di zona santai dan detak jantung stabil dari awal hingga selesai.",
      highlights: buildEasyHighlights(),
      plannedVsActualText,
      driftNote:
        decoupling !== null
          ? `Stabilitas detak jantung baik (kenaikan paruh akhir hanya ${decoupling}%).`
          : null,
      weatherNote,
      recommendation:
        "Fondasi aerobik bekerja optimal. Pertahankan usaha ringan seperti ini di hari santai berikutnya.",
    };
  }

  // Quality sessions (Tempo / Interval / Strides / Race)
  const mainQuestion = "Apakah kualitas sesi cepat ini sudah bagus?";
  if (plannedKm > 0 && actualKm < plannedKm * 0.75) {
    return {
      mainQuestion,
      verdict: "incomplete",
      verdictBadge: "Lebih Pendek dari Rencana",
      qualityVerdict: "Cukup Baik",
      qualitySummary:
        "Volume lari lebih pendek dari rencana (< 75%), sehingga rangsangan latihan belum penuh — tetap baik jika berhenti lebih awal demi mencegah cedera.",
      highlights: [
        `Jarak tercatat ${actualKm.toFixed(1).replace(".", ",")} km dari rencana ${plannedKm.toFixed(1).replace(".", ",")} km.`,
        ...(avgCadence ? [`Cadence rata-rata ${avgCadence} spm.`] : []),
      ],
      plannedVsActualText,
      driftNote: null,
      weatherNote,
      recommendation:
        "Jika berhenti lebih awal karena lelah atau tidak nyaman, catat Skala Usaha jujur agar rencana otomatis menjaga pemulihan.",
    };
  }

  // Rich evaluation for completed quality runs
  const highlights: string[] = [];
  let paceAssessment: "faster" | "on_target" | "slower" | "unknown" = "unknown";

  if (avgWorkPaceSec && options.targetPaceLowS && options.targetPaceHighS) {
    if (avgWorkPaceSec < options.targetPaceLowS - 15) {
      paceAssessment = "faster";
      highlights.push(
        `Pace segmen kerja rata-rata ${formatPaceSecPerKmId(avgWorkPaceSec)}, lebih cepat dari target (${targetPaceLabel}).`,
      );
    } else if (avgWorkPaceSec <= options.targetPaceHighS + 10) {
      paceAssessment = "on_target";
      highlights.push(
        `Pace segmen kerja rata-rata ${formatPaceSecPerKmId(avgWorkPaceSec)}, tepat di rentang target (${targetPaceLabel}).`,
      );
    } else {
      paceAssessment = "slower";
      highlights.push(
        `Pace segmen kerja rata-rata ${formatPaceSecPerKmId(avgWorkPaceSec)} (target ${targetPaceLabel}).`,
      );
    }
  } else if (actualPaceSec) {
    highlights.push(
      `Pace rata-rata keseluruhan ${formatPaceSecPerKmId(actualPaceSec)}.`,
    );
  }

  if (workPaceSpreadSec !== null && workLaps.length >= 2) {
    highlights.push(
      workPaceSpreadSec <= 25
        ? `Konsistensi antar segmen kerja terjaga baik (selisih pace ${workPaceSpreadSec} detik/km).`
        : `Variasi pace antar segmen kerja cukup lebar (selisih ${workPaceSpreadSec} detik/km).`,
    );
  }

  const z5Warning =
    z5Pct !== null &&
    z5Pct >= 15 &&
    sessionType !== "interval" &&
    sessionType !== "race";

  if (z4Pct !== null && z5Pct !== null) {
    highlights.push(
      `Distribusi intensitas: ${z4Pct}% di Zona 4 dan ${z5Pct}% di Zona 5${z5Warning ? " (agak tinggi untuk sesi tempo)" : ""}.`,
    );
  } else if (cleanHr && targetHr) {
    highlights.push(
      `Detak jantung rata-rata ${cleanHr} denyut/menit vs sasaran Zona ${targetHr.zoneNumber} (${targetHr.minBpm}–${targetHr.maxBpm} denyut/menit).`,
    );
  }

  if (avgCadence) {
    highlights.push(
      `Cadence ${avgCadence} spm${avgCadence >= 170 ? " — irama langkah sudah efisien dan cepat." : " — cukup stabil."}`,
    );
  }

  const qualityVerdict: SessionAutoReview["qualityVerdict"] =
    z5Warning || paceAssessment === "faster"
      ? "Baik"
      : paceAssessment === "slower" && !isTropicalHeat
        ? "Cukup Baik"
        : "Sangat Baik";

  const qualitySummary =
    paceAssessment === "faster" && z5Warning
      ? `Kualitas lari kuat (${actualKm.toFixed(1).replace(".", ",")} km tuntas dengan pace inti lebih cepat dari target), namun ${z5Pct}% waktu sempat masuk Zona 5 sehingga intensitasnya lebih keras dari sesi ambang murni.`
      : paceAssessment === "faster"
        ? `Kualitas lari sangat kuat — jarak ${actualKm.toFixed(1).replace(".", ",")} km terpenuhi penuh dengan pace segmen kerja lebih cepat dari target dan detak jantung tetap terkendali.`
        : paceAssessment === "slower"
          ? isTropicalHeat
            ? "Kualitas usaha tetap bagus — pace sedikit melambat wajar karena beban panas tropis, sementara detak jantung tetap bekerja di zona sasaran."
            : "Kualitas lari cukup baik — jarak terpenuhi penuh, meski pace segmen kerja masih sedikit di bawah target."
          : `Kualitas lari sangat baik — jarak ${actualKm.toFixed(1).replace(".", ",")} km terpenuhi penuh dengan intensitas dan detak jantung tepat di zona latihan yang dituju.`;

  return {
    mainQuestion,
    verdict: "on_target",
    verdictBadge:
      qualityVerdict === "Sangat Baik"
        ? "Kualitas Sangat Baik"
        : qualityVerdict === "Baik"
          ? "Kualitas Baik"
          : "Cukup Baik",
    qualityVerdict,
    qualitySummary,
    highlights,
    plannedVsActualText,
    driftNote:
      cleanHr && targetHr
        ? `Rata-rata ${cleanHr} denyut/menit vs sasaran Zona ${targetHr.zoneNumber} (${targetHr.minBpm}–${targetHr.maxBpm} denyut/menit).`
        : null,
    weatherNote,
    recommendation:
      z5Warning || paceAssessment === "faster"
        ? "Pada sesi ambang berikutnya, tahan sedikit lebih santai agar tidak terlalu lama masuk Zona 5. Pastikan sesi berikutnya berupa Lari Santai atau Istirahat penuh."
        : "Pastikan sesi berikutnya berupa Lari Santai atau Istirahat penuh agar otot menyerap rangsangan latihan.",
  };
}

export function buildWeeklyCoachDigest(options: {
  todayIso: string;
  nowHour?: number;
  weeklyVolume: WeeklyVolumePoint[];
  consistency: ConsistencyWeekPoint[];
  hrZoneDistribution: HrZoneDistributionItem[];
  banister: BanisterFitnessSnapshot;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
}): WeeklyCoachDigest {
  const dow = getDayOfWeekIso(options.todayIso);
  const isSunday = dow === 0;
  const showEvaluationBadge =
    (dow === 0 && (options.nowHour === undefined || options.nowHour >= 18)) ||
    dow === 1;
  const activeWeekIdx =
    options.weeks.find((w) =>
      options.sessions.some(
        (s) => s.planWeekId === w.id && s.date === options.todayIso,
      ),
    )?.weekIndex ??
    options.weeklyVolume[options.weeklyVolume.length - 1]?.weekIndex ??
    1;

  const volPoint =
    options.weeklyVolume.find((w) => w.weekIndex === activeWeekIdx) ??
    options.weeklyVolume[options.weeklyVolume.length - 1];
  const consPoint = options.consistency.find(
    (c) => c.weekIndex === activeWeekIdx,
  );

  const achievement = volPoint
    ? `Minggu ke-${activeWeekIdx}: tercatat ${volPoint.actualKm.toFixed(1).replace(".", ",")} km${
        volPoint.plannedKm > 0
          ? ` dari target ${volPoint.plannedKm.toFixed(1).replace(".", ",")} km`
          : ""
      }${
        consPoint && consPoint.totalActiveCount > 0
          ? ` (${consPoint.completedCount}/${consPoint.totalActiveCount} sesi selesai)`
          : ""
      }.`
    : "Belum ada volume mingguan yang tercatat minggu ini.";

  const z12Pct =
    (options.hrZoneDistribution[0]?.pct ?? 0) +
    (options.hrZoneDistribution[1]?.pct ?? 0);

  let focusImprovement =
    "Pertahankan ritme saat ini dan pastikan minimal 1 hari istirahat penuh tetap bersih sebelum Long Run.";
  if (options.banister.formState === "fatigued") {
    focusImprovement =
      "Fokus utama minggu depan: jaga semua Lari Santai benar-benar pelan di Zona 2 karena Kesiapan Tubuh sedang butuh pemulihan ekstra.";
  } else if (
    options.hrZoneDistribution.some((z) => z.runsCount > 0) &&
    z12Pct < 70
  ) {
    focusImprovement = `Fokus perbaikan: porsi Zona 1–2 baru ${z12Pct}% — turunkan sedikit pace pada hari Lari Santai agar detak jantung tetap di Zona 2.`;
  }

  const nextWeek = options.weeks.find((w) => w.weekIndex === activeWeekIdx + 1);
  let nextWeekPreview =
    "Minggu berikutnya menyesuaikan progres bertahap sesuai target rencanamu.";
  if (nextWeek) {
    const nextRuns = options.sessions.filter(
      (s) => s.planWeekId === nextWeek.id && isRunningSessionType(s.type),
    );
    const keySession = nextRuns.find(
      (s) =>
        s.type === "long_run" || s.type === "tempo" || s.type === "interval",
    );
    nextWeekPreview = `Pratinjau Minggu ke-${nextWeek.weekIndex}: target ${nextWeek.targetKm.toFixed(1).replace(".", ",")} km dalam ${nextRuns.length} sesi lari${
      nextWeek.isCutback ? " (Minggu Pemulihan)" : ""
    }${keySession ? `, dengan sesi utama ${keySession.title}` : ""}.`;
  }

  return {
    weekIndex: activeWeekIdx,
    achievement,
    focusImprovement,
    nextWeekPreview,
    isSunday,
    showEvaluationBadge,
  };
}

/**
 * Summarizes overall training direction over the last 28 days vs the previous 28 days
 * into plain Bahasa Indonesia for immediate comprehension on /progress.
 */
export function computeProgressOverallVerdict(options: {
  activities: ProgressActivityInput[];
  easyTrend: EasyEfficiencyPoint[];
  easyTrendVerdict: EasyTrendVerdict;
  easyTrendVerdictLabel: string;
  banister: BanisterFitnessSnapshot;
  todayIso: string;
  timezone?: string;
}): ProgressOverallVerdict {
  const {
    activities,
    easyTrend,
    easyTrendVerdict,
    easyTrendVerdictLabel,
    banister,
    todayIso,
    timezone = "Asia/Jakarta",
  } = options;

  const recent28Start = addDaysIso(todayIso, -27);
  const prev28Start = addDaysIso(todayIso, -55);
  const prev28End = addDaysIso(todayIso, -28);

  let recentM = 0;
  let prevM = 0;
  for (const act of activities) {
    const iso = formatTimestampDateInTimezone(act.startedAt, timezone);
    if (iso >= recent28Start && iso <= todayIso) {
      recentM += act.distanceM;
    } else if (iso >= prev28Start && iso <= prev28End) {
      prevM += act.distanceM;
    }
  }

  const volume4wKm = Math.round((recentM / 1000) * 10) / 10;
  const prevVolume4wKm = Math.round((prevM / 1000) * 10) / 10;
  const volumeDeltaPct =
    prevVolume4wKm >= 3
      ? Math.round(((volume4wKm - prevVolume4wKm) / prevVolume4wKm) * 100)
      : null;

  const startCtl = banister.series[0]?.ctl ?? banister.currentCtl;
  const ctlDelta28d = Math.round((banister.currentCtl - startCtl) * 10) / 10;

  const latestEasy = easyTrend[easyTrend.length - 1] ?? null;

  const volumeSignal: ProgressSignalTile = {
    id: "volume",
    label: "Volume 4 Minggu",
    value: `${volume4wKm.toFixed(1).replace(".", ",")} km`,
    deltaText:
      volumeDeltaPct !== null
        ? `${volumeDeltaPct >= 0 ? "+" : ""}${volumeDeltaPct}% dibanding 4 minggu lalu`
        : volume4wKm > 0
          ? "Periode 4 minggu awal"
          : "Belum ada jarak tercatat",
    direction:
      volumeDeltaPct === null
        ? "neutral"
        : volumeDeltaPct >= 5
          ? "up"
          : volumeDeltaPct <= -10
            ? "down"
            : "neutral",
    tone:
      volumeDeltaPct !== null && volumeDeltaPct >= 5 ? "positive" : "neutral",
  };

  const efficiencySignal: ProgressSignalTile = {
    id: "efficiency",
    label: "Efisiensi Lari Santai",
    value: latestEasy ? formatPaceSecPerKmId(latestEasy.paceSecPerKm) : "—",
    deltaText: latestEasy?.avgHr
      ? `${latestEasy.avgHr} denyut/menit · ${easyTrendVerdictLabel}`
      : easyTrendVerdictLabel,
    direction:
      easyTrendVerdict === "improving"
        ? "up"
        : easyTrendVerdict === "declining"
          ? "down"
          : "neutral",
    tone:
      easyTrendVerdict === "improving"
        ? "positive"
        : easyTrendVerdict === "declining"
          ? "warning"
          : "neutral",
  };

  const enduranceSignal: ProgressSignalTile = {
    id: "endurance",
    label: "Daya Tahan 6 Minggu",
    value: banister.currentCtl.toFixed(1),
    deltaText:
      ctlDelta28d >= 0.5
        ? `+${ctlDelta28d.toFixed(1)} dalam 28 hari`
        : ctlDelta28d <= -0.5
          ? `${ctlDelta28d.toFixed(1)} dalam 28 hari`
          : "Stabil 28 hari terakhir",
    direction:
      ctlDelta28d >= 0.5 ? "up" : ctlDelta28d <= -0.5 ? "down" : "neutral",
    tone: ctlDelta28d >= 0.5 ? "positive" : "neutral",
  };

  const readinessSignal: ProgressSignalTile = {
    id: "readiness",
    label: "Kesiapan Tubuh",
    value:
      banister.currentTsb >= 0
        ? `+${banister.currentTsb.toFixed(1)}`
        : banister.currentTsb.toFixed(1),
    deltaText: banister.formLabel,
    direction:
      banister.formState === "fresh"
        ? "up"
        : banister.formState === "fatigued"
          ? "down"
          : "neutral",
    tone:
      banister.formState === "fresh"
        ? "positive"
        : banister.formState === "fatigued"
          ? "warning"
          : "neutral",
  };

  let status: ProgressOverallVerdict["status"] = "steady";
  let badgeLabel = "Progres Stabil";
  let headline = "Konsistensi latihanmu terjaga dengan baik.";
  let explanation =
    "Fondasi aerobik dan porsi latihan berjalan seimbang tanpa lonjakan kelelahan berlebih.";

  if (activities.length === 0) {
    status = "starting";
    badgeLabel = "Mulai Mencatat";
    headline = "Belum ada riwayat lari yang cukup untuk dianalisis.";
    explanation =
      "Selesaikan beberapa sesi atau sinkronkan jam tangan agar Cadenza dapat membaca perkembangan pace dan daya tahanmu.";
  } else if (
    banister.formState === "fatigued" ||
    (easyTrendVerdict === "declining" && ctlDelta28d < 0)
  ) {
    status = "recovering";
    badgeLabel = "Perlu Pemulihan";
    headline = "Tubuh butuh sedikit jeda agar progres kembali naik.";
    explanation =
      banister.formState === "fatigued"
        ? "Beban 7 hari terakhir lebih tinggi daripada daya tahan dasarmu. Pilih lari santai atau istirahat 1–2 hari sebelum sesi keras berikutnya."
        : "Detak jantung saat lari santai sedikit naik akhir-akhir ini. Pertahankan pace lebih ringan hingga tubuh kembali segar.";
  } else if (
    easyTrendVerdict === "improving" ||
    ctlDelta28d >= 1.5 ||
    (volumeDeltaPct !== null && volumeDeltaPct >= 10)
  ) {
    status = "improving";
    badgeLabel = "Progres Meningkat";
    headline =
      easyTrendVerdict === "improving"
        ? "Kebugaranmu meningkat: lari santai makin efisien."
        : "Daya tahan dasarmu bertumbuh positif dalam 4 minggu terakhir.";
    explanation = `Volume 4 minggu tercatat ${volume4wKm.toFixed(1).replace(".", ",")} km dengan daya tahan ${
      ctlDelta28d >= 0 ? `naik +${ctlDelta28d.toFixed(1)}` : "terjaga"
    } dan status tubuh ${banister.formLabel.toLowerCase()}.`;
  }

  return {
    status,
    badgeLabel,
    headline,
    explanation,
    ctlDelta28d,
    volume4wKm,
    prevVolume4wKm,
    volumeDeltaPct,
    signals: [volumeSignal, efficiencySignal, enduranceSignal, readinessSignal],
  };
}

export function buildProgressBundle(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  activities: ProgressActivityInput[];
  todayIso: string;
  timezone?: string;
  nowHour?: number;
  vdot: number | null;
  recentRace?: { distanceM: number; timeS: number };
  goal?: { distanceM: number; targetTimeS?: number; surface?: RaceSurface };
  weeklyKm4w?: number;
  hrZones?: CustomHeartRateZones;
  hrMax?: number | null;
  hrRest?: number | null;
}): ProgressBundle {
  const timezone = options.timezone ?? "Asia/Jakarta";
  const { series: weeklyVolume, summary: volumeSummary } =
    computeWeeklyVolumeSeries({
      weeks: options.weeks,
      sessions: options.sessions,
      logs: options.logs,
      activities: options.activities,
      todayIso: options.todayIso,
      timezone,
    });

  const {
    points: easyTrend,
    summary: easyTrendSummary,
    verdict: easyTrendVerdict,
    verdictLabel: easyTrendVerdictLabel,
  } = computeEasyPaceHrTrend({
    sessions: options.sessions,
    logs: options.logs,
    activities: options.activities,
    hrMax: options.hrMax,
    easyHrMaxBpm: options.hrZones?.easy.maxBpm ?? null,
    timezone,
  });

  const banister = computeBanisterFitnessSeries({
    activities: options.activities,
    logs: options.logs,
    sessions: options.sessions,
    todayIso: options.todayIso,
    timezone,
  });

  const {
    points: consistency,
    overallPct: consistencyPctOverall,
    summary: consistencySummary,
  } = computeConsistencyMatrix({
    weeks: options.weeks,
    sessions: options.sessions,
    activities: options.activities,
    todayIso: options.todayIso,
    timezone,
  });

  // Derive benchmark 5K reference for Riegel/Vickers predictions
  const zones = options.vdot
    ? resolveTrainingZones({
        recentRace: {
          distanceM: 5_000,
          timeS: Math.round(
            resolveTrainingZones({
              recentRace: options.recentRace,
              goal: options.goal,
            }).zones.interval.fastSecPerKm * 5,
          ),
        },
      })
    : resolveTrainingZones({
        recentRace: options.recentRace,
        goal: options.goal,
      });

  const knownDistanceM = options.recentRace?.distanceM ?? 5_000;
  const knownTimeS =
    options.recentRace?.timeS ??
    Math.round(zones.zones.threshold.slowSecPerKm * 5 * 0.94);

  const predictionTargets = [
    { label: "5K", distanceM: 5_000 },
    { label: "10K", distanceM: 10_000 },
    { label: "Half Marathon", distanceM: 21_097 },
    { label: "Marathon", distanceM: 42_195 },
  ] as const;

  const isPredictionsHidden =
    options.goal?.surface === "trail" ||
    (options.goal?.distanceM ?? 0) > 42_195;

  const predictionsDisabledReason = isPredictionsHidden
    ? options.goal?.surface === "trail"
      ? "Tidak tersedia untuk medan Trail karena rute menanjak/turunan tidak dapat diprediksi dengan rumus pace aspal."
      : "Tidak tersedia untuk jarak ultra di atas 42,2 km."
    : null;

  const predictions = isPredictionsHidden
    ? []
    : predictionTargets.map((target) => ({
        label: target.label,
        ...predictRaceTimeRange({
          knownDistanceM,
          knownTimeS,
          targetDistanceM: target.distanceM,
          weeklyKm4w: options.weeklyKm4w,
        }),
      }));

  const predictionSummary = isPredictionsHidden
    ? (predictionsDisabledReason ??
      "Tidak tersedia untuk medan atau jarak ini.")
    : options.vdot
      ? `Perkiraan waktu finis dari catatan kebugaran Anda saat ini (skor kebugaran ${options.vdot.toFixed(1)}). Hasil asli saat lomba tetap dipengaruhi cuaca, rute, dan kondisi hari H — bukan jaminan.`
      : "Perkiraan waktu awal dari target kecepatan latihan saat ini. Catat hasil lari atau lomba terbaru agar perkiraannya lebih akurat.";

  const { items: hrZoneDistribution, summary: hrZoneSummary } =
    computeHrZoneDistribution({
      activities: options.activities,
      todayIso: options.todayIso,
      timezone,
      hrZones: options.hrZones,
      hrMax: options.hrMax,
      hrRest: options.hrRest,
    });

  const estimatedVo2max = isPredictionsHidden
    ? {
        value: null,
        category: "Tidak berlaku",
        summary:
          "Skor Kebugaran Lari (VO2max) dan Prediksi Lomba disembunyikan untuk medan Trail dan jarak di atas 42 km.",
      }
    : computeEstimatedVo2max({
        vdot: options.vdot,
        recentRace: options.recentRace,
        activities: options.activities,
        todayIso: options.todayIso,
        timezone,
      });

  const weeklyDigest = buildWeeklyCoachDigest({
    todayIso: options.todayIso,
    nowHour: options.nowHour,
    weeklyVolume,
    consistency,
    hrZoneDistribution,
    banister,
    weeks: options.weeks,
    sessions: options.sessions,
  });

  const totalRunKm =
    Math.round(
      (options.activities.reduce((acc, a) => acc + a.distanceM, 0) / 1000) * 10,
    ) / 10;

  const overallVerdict = computeProgressOverallVerdict({
    activities: options.activities,
    easyTrend,
    easyTrendVerdict,
    easyTrendVerdictLabel,
    banister,
    todayIso: options.todayIso,
    timezone,
  });

  return {
    hasActivePlan: options.weeks.length > 0,
    overallVerdict,
    weeklyVolume,
    volumeSummary,
    easyTrend,
    easyTrendSummary,
    easyTrendVerdict,
    easyTrendVerdictLabel,
    banister,
    consistency,
    consistencyPctOverall,
    consistencySummary,
    predictions,
    predictionsDisabledReason,
    predictionSummary,
    hrZoneDistribution,
    hrZoneSummary,
    estimatedVo2max,
    weeklyDigest,
    totalActivitiesSynced: options.activities.length,
    totalRunKm,
  };
}
