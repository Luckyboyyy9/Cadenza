import type {
  DbPlanWeekRow,
  DbSessionLogSummary,
  DbSessionRow,
} from "@/lib/training/dashboard";
import { isRunningSessionType } from "@/lib/training/dashboard";
import { addDaysIso, diffDaysIso } from "@/lib/training/date";
import {
  predictRaceTimeRange,
  resolveTrainingZones,
} from "@/lib/training/zones";
import type { RacePrediction, TrainingPhase } from "@/types/training";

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
  pct: number;
  tier: "high" | "mid" | "low" | "upcoming";
}

export interface ProgressBundle {
  hasActivePlan: boolean;
  weeklyVolume: WeeklyVolumePoint[];
  volumeSummary: string;
  easyTrend: EasyEfficiencyPoint[];
  easyTrendSummary: string;
  banister: BanisterFitnessSnapshot;
  consistency: ConsistencyWeekPoint[];
  consistencyPctOverall: number;
  consistencySummary: string;
  predictions: Array<RacePrediction & { label: string }>;
  predictionSummary: string;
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
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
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
}): { series: WeeklyVolumePoint[]; summary: string } {
  const { weeks, sessions, logs, activities = [], todayIso } = options;
  if (weeks.length === 0) {
    if (activities.length === 0) {
      return {
        series: [],
        summary:
          "Belum ada minggu latihan aktif. Buat rencana lari untuk mulai memantau progres volume.",
      };
    }

    // Group synced smartwatch activities into 8 trailing 7-day blocks ending on todayIso
    const bucketKm = new Array<number>(8).fill(0);
    for (const act of activities) {
      const actIso = act.startedAt.slice(0, 10);
      const ageDays = diffDaysIso(actIso, todayIso);
      if (ageDays < 0 || ageDays >= 56) continue;
      const bucketFromEnd = Math.floor(ageDays / 7); // 0 = most recent 7 days
      const idx = 7 - bucketFromEnd;
      bucketKm[idx] = (bucketKm[idx] ?? 0) + act.distanceM / 1000;
    }

    const series: WeeklyVolumePoint[] = bucketKm.map((km, idx) => ({
      weekIndex: idx + 1,
      phase: "base",
      isCutback: false,
      plannedKm: 0,
      actualKm: Math.round(km * 10) / 10,
      adherencePct: 0,
    }));
    const totalActual =
      Math.round(series.reduce((sum, p) => sum + p.actualKm, 0) * 10) / 10;

    return {
      series,
      summary: `Total ${totalActual.toFixed(1).replace(".", ",")} km tercatat dari jam tangan dalam 8 minggu terakhir. Buat rencana lari untuk membandingkan terhadap target mingguan.`,
    };
  }

  const logBySession = new Map<string, DbSessionLogSummary>();
  for (const log of logs) {
    logBySession.set(log.sessionId, log);
  }

  const orderedWeeks = [...weeks]
    .sort((a, b) => a.weekIndex - b.weekIndex)
    .slice(0, 12);

  const series: WeeklyVolumePoint[] = [];
  for (const w of orderedWeeks) {
    const weekSessions = sessions.filter((s) => s.planWeekId === w.id);
    const earliest = weekSessions[0]?.date ?? todayIso;
    if (earliest > todayIso && series.length >= 1) {
      break;
    }

    let actualM = 0;
    for (const s of weekSessions) {
      if (!isRunningSessionType(s.type) || s.status !== "completed") continue;
      const log = logBySession.get(s.id);
      actualM += log?.actualDistanceM ?? s.plannedDistanceM ?? 0;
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
    });
  }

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

  const summary =
    avgActual > 0
      ? `Rata-rata volume aktual ${avgActual.toFixed(1).replace(".", ",")} km/minggu (${avgAdherence}% dari target rencana).`
      : "Selesaikan sesi lari minggu ini atau sinkronkan jam tangan untuk mengisi grafik volume aktual.";

  return { series, summary };
}

export function computeEasyPaceHrTrend(options: {
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  activities: ProgressActivityInput[];
}): { points: EasyEfficiencyPoint[]; summary: string } {
  const { sessions, logs, activities } = options;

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

  // Fallback: include unmatched running watch activities if user hasn't matched sessions yet
  if (points.length === 0 && activities.length > 0) {
    const sorted = [...activities].sort((a, b) =>
      a.startedAt.localeCompare(b.startedAt),
    );
    for (const act of sorted.slice(-10)) {
      if (act.distanceM < 1000 || act.movingTimeS < 180) continue;
      const paceSecPerKm = Math.round(act.movingTimeS / (act.distanceM / 1000));
      const gapSecPerKm = computeGradeAdjustedPaceSecPerKm({
        distanceM: act.distanceM,
        movingTimeS: act.movingTimeS,
        elevationM: act.elevationM ?? null,
      });
      const metersPerMin = act.distanceM / (act.movingTimeS / 60);
      points.push({
        date: act.startedAt.slice(0, 10),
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
        "Belum ada sesi easy selesai dengan data pace/detak jantung untuk dianalisis.",
    };
  }

  if (points.length === 1) {
    const p = points[0];
    return {
      points,
      summary: `Titik awal tercatat: pace ${formatPaceSecPerKmId(p.paceSecPerKm)}${p.avgHr ? ` dengan HR rata-rata ${p.avgHr} bpm` : ""}. Tambah minimal 2 sesi lagi untuk melihat tren.`,
    };
  }

  const first = points[0];
  const latest = points[points.length - 1];
  const paceDelta = first.paceSecPerKm - latest.paceSecPerKm; // positive => faster
  const hrDelta =
    first.avgHr && latest.avgHr ? first.avgHr - latest.avgHr : null; // positive => lower HR

  let summary = `Terakhir tercatat ${formatPaceSecPerKmId(latest.paceSecPerKm)}${latest.avgHr ? ` (${latest.avgHr} bpm)` : ""} dibanding awal ${formatPaceSecPerKmId(first.paceSecPerKm)}.`;
  if (paceDelta > 3 && (hrDelta === null || hrDelta >= 0)) {
    summary = `Efisiensi aerobik meningkat: pace easy membaik ${paceDelta} detik/km${hrDelta && hrDelta > 0 ? ` sambil detak jantung turun ${hrDelta} bpm` : ""}.`;
  } else if (hrDelta !== null && hrDelta >= 3) {
    summary = `Jantung makin hemat energi: detak jantung easy turun ${hrDelta} bpm (${first.avgHr} → ${latest.avgHr} bpm) pada intensitas terkendali.`;
  }

  return { points: points.slice(-12), summary };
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
}): BanisterFitnessSnapshot {
  const { activities, logs, sessions, todayIso } = options;
  const loadByDate = new Map<string, number>();

  const addLoad = (dateIso: string, load: number) => {
    if (!dateIso || load <= 0) return;
    loadByDate.set(dateIso, (loadByDate.get(dateIso) ?? 0) + load);
  };

  const matchedSessionIds = new Set<string>();
  for (const act of activities) {
    const dateIso = act.startedAt.slice(0, 10);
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
  let formLabel = "Bangun Optimal";
  let summary =
    "Beban latihan seimbang antara kebugaran aerobik (CTL) dan pemulihan jangka pendek (ATL).";

  if (loadByDate.size === 0) {
    summary =
      "Catat sesi selesai atau sinkronkan jam tangan untuk mulai memetakan kurva kebugaran (CTL), kelelahan (ATL), dan form (TSB).";
  } else if (latest.tsb >= 5) {
    formState = "fresh";
    formLabel = "Segar Siap Lomba";
    summary = `Form positif (+${latest.tsb.toFixed(1)} TSB): otot pulih baik dan siap menghadapi sesi berkualitas atau hari lomba.`;
  } else if (latest.tsb < -15) {
    formState = "fatigued";
    formLabel = "Lelah Berlebih";
    summary = `Beban kelelahan tinggi (${latest.tsb.toFixed(1)} TSB): jaga easy run benar-benar santai agar adaptasi tidak berbalik menjadi kelelahan.`;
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
  todayIso: string;
}): {
  points: ConsistencyWeekPoint[];
  overallPct: number;
  summary: string;
} {
  const { weeks, sessions, todayIso } = options;
  const ordered = [...weeks]
    .sort((a, b) => a.weekIndex - b.weekIndex)
    .slice(0, 12);

  let totalCompleted = 0;
  let totalElapsedActive = 0;

  const points: ConsistencyWeekPoint[] = ordered.map((w) => {
    const active = sessions.filter(
      (s) => s.planWeekId === w.id && s.type !== "rest",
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
      : pct >= 80
        ? "high"
        : pct >= 60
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
    ordered.length === 0
      ? "Buat rencana lari untuk mulai melacak kepatuhan jadwal mingguan Anda."
      : totalElapsedActive === 0
        ? "Konsistensi mingguan akan dihitung otomatis begitu sesi minggu pertama berjalan."
        : overallPct >= 70
          ? `Konsistensi keseluruhan ${overallPct}% (${totalCompleted}/${totalElapsedActive} sesi) — memenuhi target aman ≥ 70%.`
          : `Konsistensi keseluruhan ${overallPct}% (${totalCompleted}/${totalElapsedActive} sesi). Jaga target ≥ 70% tanpa mengejar utang jarak.`;

  return { points, overallPct, summary };
}

export function buildProgressBundle(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  logs: DbSessionLogSummary[];
  activities: ProgressActivityInput[];
  todayIso: string;
  vdot: number | null;
  recentRace?: { distanceM: number; timeS: number };
  goal?: { distanceM: number; targetTimeS?: number };
  weeklyKm4w?: number;
}): ProgressBundle {
  const { series: weeklyVolume, summary: volumeSummary } =
    computeWeeklyVolumeSeries({
      weeks: options.weeks,
      sessions: options.sessions,
      logs: options.logs,
      activities: options.activities,
      todayIso: options.todayIso,
    });

  const { points: easyTrend, summary: easyTrendSummary } =
    computeEasyPaceHrTrend({
      sessions: options.sessions,
      logs: options.logs,
      activities: options.activities,
    });

  const banister = computeBanisterFitnessSeries({
    activities: options.activities,
    logs: options.logs,
    sessions: options.sessions,
    todayIso: options.todayIso,
  });

  const {
    points: consistency,
    overallPct: consistencyPctOverall,
    summary: consistencySummary,
  } = computeConsistencyMatrix({
    weeks: options.weeks,
    sessions: options.sessions,
    todayIso: options.todayIso,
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

  const predictions = predictionTargets.map((target) => ({
    label: target.label,
    ...predictRaceTimeRange({
      knownDistanceM,
      knownTimeS,
      targetDistanceM: target.distanceM,
      weeklyKm4w: options.weeklyKm4w,
    }),
  }));

  const predictionSummary = options.vdot
    ? `Rentang estimasi kebugaran saat ini (VDOT ${options.vdot.toFixed(1)}, model Riegel & Vickers-Vertosick), bukan jaminan waktu finis.`
    : "Rentang estimasi awal dari zona latihan aktif; catat hasil lomba atau time trial untuk kalibrasi lebih tajam.";

  const totalRunKm =
    Math.round(
      (options.activities.reduce((acc, a) => acc + a.distanceM, 0) / 1000) * 10,
    ) / 10;

  return {
    hasActivePlan: options.weeks.length > 0,
    weeklyVolume,
    volumeSummary,
    easyTrend,
    easyTrendSummary,
    banister,
    consistency,
    consistencyPctOverall,
    consistencySummary,
    predictions,
    predictionSummary,
    totalActivitiesSynced: options.activities.length,
    totalRunKm,
  };
}
