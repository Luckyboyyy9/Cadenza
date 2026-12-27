import { SESSION_TYPE_LABELS } from "@/lib/i18n/training-ui";
import { isRunningSessionType } from "@/lib/training/dashboard";
import type { DbPlanWeekRow, DbSessionRow } from "@/lib/training/dashboard";
import {
  addDaysIso,
  diffDaysIso,
  formatTimestampDateInTimezone,
  getDayOfWeekIso,
  getMondayOfWeekIso,
} from "@/lib/training/date";
import type { ActivityTelemetrySummary } from "@/lib/training/match";
import {
  formatPaceSecPerKmId,
  formatTimeHmsId,
  type ConsistencyWeekPoint,
  type ProgressActivityInput,
} from "@/lib/training/progress";
import {
  deriveTrainingZonesFromVdot,
  predictRaceTimeRange,
  sanitizeObservedHeartRate,
} from "@/lib/training/zones";
import type { RaceSurface, SessionType } from "@/types/training";

export type CalendarDayStatus =
  "completed" | "planned_rest" | "missed" | "sick_pause" | "upcoming";

export interface CalendarHeatmapDay {
  date: string;
  dayOfWeek: number; // 1=Mon .. 0=Sun
  status: CalendarDayStatus;
  statusLabel: string;
  sessionTitle: string | null;
  sessionType: SessionType | null;
  isCutbackWeek: boolean;
}

export interface CalendarHeatmapWeek {
  weekIndex: number;
  startDate: string;
  endDate: string;
  isCutback: boolean;
  adherencePct: number;
  days: CalendarHeatmapDay[];
}

export interface TwelveWeekConsistencyCalendar {
  weeks: CalendarHeatmapWeek[];
  eightWeekBars: ConsistencyWeekPoint[];
  consecutiveTargetWeeks: number;
  targetStreakSummary: string;
  statusCounts: Record<CalendarDayStatus, number>;
}

const DAY_STATUS_LABELS: Record<CalendarDayStatus, string> = {
  completed: "Selesai",
  planned_rest: "Istirahat Terencana",
  missed: "Terlewat",
  sick_pause: "Jeda Sakit/Cedera",
  upcoming: "Belum Tiba",
};

export function isSickPausedSession(session: {
  status: string;
  purpose: string | null;
}): boolean {
  return (
    session.status === "skipped" &&
    typeof session.purpose === "string" &&
    (session.purpose.startsWith("[Jeda Pemulihan]") ||
      session.purpose.toLowerCase().includes("jeda pemulihan karena"))
  );
}

/**
 * FR-41: Builds a 12-week daily status calendar heatmap aligned with FR-32 consistency,
 * plus 8-week adherence bars and consecutive >=70% weeks summary (never daily streak).
 */
export function buildTwelveWeekCalendarHeatmap(options: {
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  consistency: ConsistencyWeekPoint[];
  todayIso: string;
  hasActivePlan: boolean;
  activities?: ProgressActivityInput[];
  timezone?: string;
}): TwelveWeekConsistencyCalendar {
  const timezone = options.timezone ?? "Asia/Jakarta";
  const todayDow = getDayOfWeekIso(options.todayIso); // 0=Sun..6=Sat
  const offsetToMonday = todayDow === 0 ? -6 : 1 - todayDow;
  const currentMonday = addDaysIso(options.todayIso, offsetToMonday);
  const windowStart = addDaysIso(currentMonday, -11 * 7);

  const weekMetaById = new Map(options.weeks.map((w) => [w.id, w]));
  const sessionByDate = new Map<string, DbSessionRow>();
  for (const s of options.sessions) {
    const existing = sessionByDate.get(s.date);
    if (!existing || (existing.type === "rest" && s.type !== "rest")) {
      sessionByDate.set(s.date, s);
    }
  }

  const activityByDate = new Map<string, ProgressActivityInput>();
  for (const act of options.activities ?? []) {
    const iso = formatTimestampDateInTimezone(act.startedAt, timezone);
    if (!activityByDate.has(iso)) {
      activityByDate.set(iso, act);
    }
  }

  const statusCounts: Record<CalendarDayStatus, number> = {
    completed: 0,
    planned_rest: 0,
    missed: 0,
    sick_pause: 0,
    upcoming: 0,
  };

  const consistencyByWeekIndex = new Map(
    options.consistency.map((c) => [c.weekIndex, c]),
  );

  const calendarWeeks: CalendarHeatmapWeek[] = [];
  for (let wIdx = 0; wIdx < 12; wIdx++) {
    const startDate = addDaysIso(windowStart, wIdx * 7);
    const endDate = addDaysIso(startDate, 6);
    const days: CalendarHeatmapDay[] = [];
    let weekPlanMeta: DbPlanWeekRow | undefined;

    for (let d = 0; d < 7; d++) {
      const date = addDaysIso(startDate, d);
      const dayOfWeek = getDayOfWeekIso(date);
      const session = sessionByDate.get(date);
      const meta = session ? weekMetaById.get(session.planWeekId) : undefined;
      if (meta && !weekPlanMeta) weekPlanMeta = meta;
      const isCutback = meta?.isCutback ?? false;

      let status: CalendarDayStatus;
      if (options.hasActivePlan) {
        if (!session) {
          status = date > options.todayIso ? "upcoming" : "planned_rest";
        } else if (session.status === "completed") {
          status = "completed";
        } else if (isSickPausedSession(session)) {
          status = "sick_pause";
        } else if (
          session.type === "rest" ||
          (isCutback && session.status === "skipped")
        ) {
          status = "planned_rest";
        } else if (date >= options.todayIso) {
          status = "upcoming";
        } else {
          // Missed only for past active non-rest sessions
          status = "missed";
        }
      } else {
        // Planless watch-synced fallback
        const act = activityByDate.get(date);
        if (act) {
          status = "completed";
        } else if (date > options.todayIso) {
          status = "upcoming";
        } else {
          status = "planned_rest";
        }
      }

      statusCounts[status] += 1;
      days.push({
        date,
        dayOfWeek,
        status,
        statusLabel: DAY_STATUS_LABELS[status],
        sessionTitle: session?.title ?? null,
        sessionType: session?.type ?? null,
        isCutbackWeek: isCutback,
      });
    }

    const planWeekNumber = weekPlanMeta?.weekIndex ?? wIdx + 1;
    const consMatch = weekPlanMeta
      ? consistencyByWeekIndex.get(weekPlanMeta.weekIndex)
      : undefined;
    const activeNonRestDays = days.filter(
      (d) =>
        d.status === "completed" ||
        d.status === "missed" ||
        (d.status === "upcoming" &&
          d.sessionType !== null &&
          d.sessionType !== "rest"),
    ).length;
    const completedDays = days.filter((d) => d.status === "completed").length;
    const adherencePct = consMatch
      ? consMatch.pct
      : activeNonRestDays > 0
        ? Math.round((completedDays / activeNonRestDays) * 100)
        : 100;

    calendarWeeks.push({
      weekIndex: planWeekNumber,
      startDate,
      endDate,
      isCutback: weekPlanMeta?.isCutback ?? false,
      adherencePct,
      days,
    });
  }

  // Consecutive weeks achieving >= 70% target (FR-32 / Section 9 proof)
  const elapsedBars = options.consistency.filter((c) => c.tier !== "upcoming");
  let consecutiveTargetWeeks = 0;
  for (let i = elapsedBars.length - 1; i >= 0; i--) {
    if ((elapsedBars[i]?.pct ?? 0) >= 70) {
      consecutiveTargetWeeks += 1;
    } else {
      break;
    }
  }

  const historicalConsistencyBars: ConsistencyWeekPoint[] = [];
  if (
    elapsedBars.length < 8 &&
    options.activities &&
    options.activities.length > 0
  ) {
    const needed = 8 - elapsedBars.length;
    const baseHistAnchor =
      options.weeks.length > 0
        ? getMondayOfWeekIso(options.sessions[0]?.date ?? options.todayIso)
        : addDaysIso(
            getMondayOfWeekIso(options.todayIso),
            -Math.max(0, elapsedBars.length - 1) * 7,
          );

    const rawHist: ConsistencyWeekPoint[] = [];
    for (let offset = needed; offset >= 1; offset--) {
      const wStart = addDaysIso(baseHistAnchor, -offset * 7);
      const wEnd = addDaysIso(wStart, 6);
      const weekActs = (options.activities ?? []).filter((a) => {
        const iso = formatTimestampDateInTimezone(a.startedAt, timezone);
        return iso >= wStart && iso <= wEnd;
      });
      const runs = weekActs.length;
      const totalKm =
        Math.round(
          (weekActs.reduce((sum, a) => sum + a.distanceM, 0) / 1000) * 10,
        ) / 10;
      const pct = Math.min(100, Math.round((runs / 3) * 100));
      rawHist.push({
        weekIndex: -offset,
        completedCount: runs,
        totalActiveCount: Math.max(3, runs),
        totalKm,
        pct,
        tier: pct >= 70 ? "high" : pct >= 50 ? "mid" : "low",
      });
    }
    const firstNonZero = rawHist.findIndex((b) => b.completedCount > 0);
    if (firstNonZero >= 0) {
      historicalConsistencyBars.push(...rawHist.slice(firstNonZero));
    }
  }

  const eightWeekBars = [...historicalConsistencyBars, ...elapsedBars].slice(
    -8,
  );

  return {
    weeks: calendarWeeks,
    eightWeekBars,
    consecutiveTargetWeeks,
    targetStreakSummary: `Target ≥ 70% tercapai ${consecutiveTargetWeeks} minggu berturut-turut`,
    statusCounts,
  };
}

export interface SimilarSessionComparison {
  direction: "faster" | "equal" | "slower" | "none";
  deltaPaceSecPerKm: number | null;
  comparatorDateIso: string | null;
  summaryText: string;
}

/**
 * FR-42: Deterministic comparison against the latest completed similar session
 * (same type, duration within +-20%, within 6 weeks, avg heart rate within +-5 denyut/menit).
 * Never sent to LLM.
 */
export function buildSimilarSessionComparison(options: {
  currentSession: {
    id: string;
    type: SessionType;
    date: string;
  };
  currentActivity: {
    id: string;
    distanceM: number;
    movingTimeS: number;
    avgHr: number | null;
    startedAt: string;
  };
  historicalSessions: DbSessionRow[];
  historicalActivities: ProgressActivityInput[];
  timezone?: string;
}): SimilarSessionComparison {
  const {
    currentSession,
    currentActivity,
    timezone = "Asia/Jakarta",
  } = options;
  const currHr = sanitizeObservedHeartRate(currentActivity.avgHr);
  if (
    !currHr ||
    currentActivity.distanceM < 300 ||
    currentActivity.movingTimeS < 180
  ) {
    return {
      direction: "none",
      deltaPaceSecPerKm: null,
      comparatorDateIso: null,
      summaryText:
        "Belum ada sesi pembanding dengan rekaman detak jantung dan durasi serupa.",
    };
  }

  const currentPaceSec =
    currentActivity.movingTimeS / (currentActivity.distanceM / 1000);
  const currentDateIso = formatTimestampDateInTimezone(
    currentActivity.startedAt,
    timezone,
  );
  const sessionMap = new Map(options.historicalSessions.map((s) => [s.id, s]));

  const candidates = options.historicalActivities
    .filter((act) => {
      if (act.id === currentActivity.id) return false;
      if (act.distanceM < 300 || act.movingTimeS < 180) return false;

      const actDate = formatTimestampDateInTimezone(act.startedAt, timezone);
      const ageDays = diffDaysIso(actDate, currentDateIso);
      if (ageDays < 1 || ageDays > 42) return false;

      const matched = act.matchedSessionId
        ? sessionMap.get(act.matchedSessionId)
        : undefined;
      if (!matched || matched.type !== currentSession.type) return false;

      const durRatio = act.movingTimeS / currentActivity.movingTimeS;
      if (durRatio < 0.8 || durRatio > 1.2) return false;

      const histHr = sanitizeObservedHeartRate(act.avgHr);
      if (!histHr || Math.abs(histHr - currHr) > 5) return false;

      return true;
    })
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  const latest = candidates[0];
  if (!latest) {
    return {
      direction: "none",
      deltaPaceSecPerKm: null,
      comparatorDateIso: null,
      summaryText:
        "Belum ada sesi sejenis berdurasi ±20% dan detak jantung setara dalam 6 minggu terakhir sebagai pembanding.",
    };
  }

  const histPaceSec = latest.movingTimeS / (latest.distanceM / 1000);
  // Negative means current run is faster (fewer seconds per km)
  const deltaPace = Math.round(currentPaceSec - histPaceSec);
  const typeLabel = SESSION_TYPE_LABELS[currentSession.type] ?? "sesi sejenis";
  const compDate = formatTimestampDateInTimezone(latest.startedAt, timezone);

  if (deltaPace <= -3) {
    return {
      direction: "faster",
      deltaPaceSecPerKm: deltaPace,
      comparatorDateIso: compDate,
      summaryText: `Dibanding ${typeLabel} terakhir (${compDate}): ${Math.abs(deltaPace)} detik/km lebih cepat pada detak jantung yang sama.`,
    };
  }

  if (deltaPace >= 3) {
    return {
      direction: "slower",
      deltaPaceSecPerKm: deltaPace,
      comparatorDateIso: compDate,
      summaryText: `Dibanding ${typeLabel} terakhir (${compDate}): ${deltaPace} detik/km lebih lambat pada detak jantung yang sama.`,
    };
  }

  return {
    direction: "equal",
    deltaPaceSecPerKm: deltaPace,
    comparatorDateIso: compDate,
    summaryText: `Dibanding ${typeLabel} terakhir (${compDate}): pace setara pada detak jantung yang sama.`,
  };
}

export interface RaceReportSummary {
  activityId: string;
  raceName: string | null;
  surface: RaceSurface;
  dateIso: string;
  distanceM: number;
  distanceKm: number;
  distanceLabel: string;
  officialTimeS: number;
  officialTimeLabel: string;
  paceLabel: string;
  avgHr: number | null;
  elevationM: number | null;
  notes: string | null;
  predictedExpectedS: number | null;
  predictedRangeLabel: string | null;
  firstHalfPaceLabel: string | null;
  secondHalfPaceLabel: string | null;
  splitVerdict: "negative" | "positive" | "even" | "no_splits";
  splitSummaryLabel: string;
  fiveKmSplits: Array<{
    kmLabel: string;
    paceLabel: string;
    durationLabel: string;
  }>;
  hasLateHrDrift: boolean;
  nextBlockNote: string;
  provider: string;
  isMainRace: boolean;
  deltaVsPreviousSec: number | null;
  isPersonalBest: boolean;
}

export interface RaceActivityWithRaw extends ProgressActivityInput {
  telemetrySummary?: ActivityTelemetrySummary | null;
  isRaceFlag?: boolean;
  raceName?: string | null;
  surface?: RaceSurface | null;
  notes?: string | null;
  activityType?: string | null;
  activityName?: string | null;
}

export interface RaceRecapStats {
  totalRaces: number;
  furthestKm: number;
  latestRaceDateIso: string | null;
  pbTrendSummary: string;
}

export interface WatchRaceCandidate {
  activityId: string;
  dateIso: string;
  distanceM: number;
  distanceKm: number;
  distanceLabel: string;
  movingTimeS: number;
  durationLabel: string;
  paceLabel: string;
  avgHr: number | null;
  elevationM: number | null;
  provider: string;
}

function resolveDistanceLabel(distanceM: number): string {
  if (distanceM >= 40_000) return "Marathon";
  if (distanceM >= 20_000 && distanceM <= 22_500) return "Half Marathon";
  if (distanceM >= 9_500 && distanceM <= 10_600) return "10K";
  if (distanceM >= 4_700 && distanceM <= 5_400) return "5K";
  return `${(distanceM / 1000).toFixed(1).replace(".", ",")} km`;
}

/**
 * FR-43: Builds structured post-race analysis cards comparing official finish time
 * vs pre-race prediction, half-race pace progression, 5 km segments, and drift flag.
 * Pure deterministic output; zero LLM or finish-time promises.
 */
export function buildRaceReports(options: {
  activities: RaceActivityWithRaw[];
  sessions: DbSessionRow[];
  preRaceVdot: number | null;
  preRaceWeeklyKm4w?: number | null;
  mainRaceDate?: string | null;
  secondaryRaceDates?: string[];
  suppressPredictions?: boolean;
  limit?: number;
  timezone?: string;
}): RaceReportSummary[] {
  const timezone = options.timezone ?? "Asia/Jakarta";
  const sessionMap = new Map(options.sessions.map((s) => [s.id, s]));
  const secondarySet = new Set(options.secondaryRaceDates ?? []);
  const maxItems = Math.max(1, options.limit ?? 50);

  const raceActs = options.activities
    .filter((act) => {
      if (act.distanceM < 3_000 || act.movingTimeS < 300) return false;
      const matched = act.matchedSessionId
        ? sessionMap.get(act.matchedSessionId)
        : undefined;
      return matched?.type === "race" || act.isRaceFlag === true;
    })
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  // Fastest time per normalized distance category for Personal Best tagging
  const bestTimeByDist = new Map<string, number>();
  for (const act of raceActs) {
    const label = resolveDistanceLabel(act.distanceM);
    const prev = bestTimeByDist.get(label);
    if (prev === undefined || act.movingTimeS < prev) {
      bestTimeByDist.set(label, act.movingTimeS);
    }
  }

  return raceActs.slice(0, maxItems).map((act, idx) => {
    const distanceLabel = resolveDistanceLabel(act.distanceM);
    const bestForCategory = bestTimeByDist.get(distanceLabel);
    const isPersonalBest =
      bestForCategory !== undefined && act.movingTimeS === bestForCategory;

    // Find next older race in the same distance category to compute progression delta
    const prevSameDist = raceActs
      .slice(idx + 1)
      .find((older) => resolveDistanceLabel(older.distanceM) === distanceLabel);
    const deltaVsPreviousSec = prevSameDist
      ? act.movingTimeS - prevSameDist.movingTimeS
      : null;

    const paceSecPerKm = Math.round(act.movingTimeS / (act.distanceM / 1000));
    const paceLabel = formatPaceSecPerKmId(paceSecPerKm);
    const avgHr = sanitizeObservedHeartRate(act.avgHr);
    const elevationM =
      typeof act.elevationM === "number" && act.elevationM > 0
        ? Math.round(act.elevationM)
        : null;
    const effectiveSurface: RaceSurface =
      act.surface === "trail" ||
      (act.distanceM > 42_500 && (elevationM ?? 0) >= 800)
        ? "trail"
        : "road";
    const pred =
      !options.suppressPredictions &&
      act.distanceM <= 42_195 &&
      options.preRaceVdot &&
      options.preRaceVdot >= 15
        ? (() => {
            const vdotZones = deriveTrainingZonesFromVdot(
              options.preRaceVdot,
              "vdot",
            );
            const knownTimeS = Math.round(
              vdotZones.zones.threshold.slowSecPerKm * 5 * 0.94,
            );
            return predictRaceTimeRange({
              knownDistanceM: 5_000,
              knownTimeS,
              targetDistanceM: act.distanceM,
              weeklyKm4w: options.preRaceWeeklyKm4w ?? 25,
            });
          })()
        : null;

    const tel = act.telemetrySummary ?? null;
    const p1 = tel?.firstHalfPaceSecPerKm ?? null;
    const p2 = tel?.secondHalfPaceSecPerKm ?? null;

    let splitVerdict: RaceReportSummary["splitVerdict"] = "no_splits";
    let splitSummaryLabel =
      "Data paruh pertama vs paruh kedua belum tersedia dari file/jam.";

    if (p1 && p2) {
      const diff = p2 - p1;
      if (diff <= -3) {
        splitVerdict = "negative";
        splitSummaryLabel = `Paruh kedua lebih cepat ${Math.abs(diff)} detik/km dibanding paruh pertama.`;
      } else if (diff >= 3) {
        splitVerdict = "positive";
        splitSummaryLabel = `Paruh kedua melambat ${diff} detik/km dibanding paruh pertama.`;
      } else {
        splitVerdict = "even";
        splitSummaryLabel =
          "Ritme paruh pertama vs paruh kedua terjaga merata.";
      }
    }

    const hasLateHrDrift =
      typeof act.aerobicDecouplingPct === "number" &&
      act.aerobicDecouplingPct > 5;

    let nextBlockNote =
      "Ambil fase pemulihan 7–14 hari terlebih dahulu sebelum menaikkan volume di blok latihan berikutnya.";
    if (splitVerdict === "negative") {
      nextBlockNote =
        "Kendali pace paruh awal sangat baik. Setelah pemulihan 7–14 hari, fokus blok berikutnya dapat menambah porsi daya tahan aerobik secara bertahap.";
    } else if (splitVerdict === "positive" || hasLateHrDrift) {
      nextBlockNote =
        "Paruh akhir terasa lebih berat; setelah pemulihan penuh, blok berikutnya sebaiknya memperkuat Long Run santai dan strategi hidrasi.";
    }

    const actDateIso = formatTimestampDateInTimezone(act.startedAt, timezone);
    const isSecondaryMatch = secondarySet.has(actDateIso);
    const isMainRace =
      !isSecondaryMatch &&
      (!options.mainRaceDate || actDateIso >= options.mainRaceDate);

    return {
      activityId: act.id,
      raceName: act.raceName ?? null,
      surface: effectiveSurface,
      dateIso: actDateIso,
      distanceM: act.distanceM,
      distanceKm: Math.round((act.distanceM / 1000) * 10) / 10,
      distanceLabel,
      officialTimeS: act.movingTimeS,
      officialTimeLabel: formatTimeHmsId(act.movingTimeS),
      paceLabel,
      avgHr,
      elevationM,
      notes: act.notes ?? null,
      predictedExpectedS: pred?.expectedTimeS ?? null,
      predictedRangeLabel: pred
        ? `${formatTimeHmsId(pred.optimisticTimeS)} – ${formatTimeHmsId(pred.conservativeTimeS)}`
        : null,
      firstHalfPaceLabel: p1 ? formatPaceSecPerKmId(p1) : null,
      secondHalfPaceLabel: p2 ? formatPaceSecPerKmId(p2) : null,
      splitVerdict,
      splitSummaryLabel,
      fiveKmSplits: (tel?.fiveKmSplits ?? []).map((sp) => ({
        kmLabel: sp.kmLabel,
        paceLabel: formatPaceSecPerKmId(sp.paceSecPerKm),
        durationLabel: formatTimeHmsId(sp.durationS),
      })),
      hasLateHrDrift,
      nextBlockNote,
      provider: act.provider,
      isMainRace,
      deltaVsPreviousSec,
      isPersonalBest,
    };
  });
}

export function buildRaceRecapStats(
  reports: RaceReportSummary[],
  personalRecords: PersonalRecordItem[],
): RaceRecapStats {
  const furthestKm =
    reports.length > 0 ? Math.max(...reports.map((r) => r.distanceKm)) : 0;
  const latestRaceDateIso = reports[0]?.dateIso ?? null;

  let pbTrendSummary =
    "Catat lomba pertamamu atau tandai lari dari jam tangan untuk mulai melihat perbandingan antar lomba.";

  if (reports.length === 1) {
    const r = reports[0]!;
    pbTrendSummary = `1 lomba tercatat (${r.raceName ?? r.distanceLabel}: ${r.officialTimeLabel}). Tambah catatan lomba berikutnya di jarak sama untuk melihat peningkatan waktumu.`;
  } else if (reports.length >= 2) {
    const withDelta = reports.find((r) => r.deltaVsPreviousSec !== null);
    if (withDelta && withDelta.deltaVsPreviousSec !== null) {
      const absSec = Math.abs(withDelta.deltaVsPreviousSec);
      const minPart = Math.floor(absSec / 60);
      const secPart = absSec % 60;
      const diffStr =
        minPart > 0 ? `${minPart} menit ${secPart} detik` : `${secPart} detik`;
      if (withDelta.deltaVsPreviousSec < -2) {
        pbTrendSummary = `Lomba ${withDelta.distanceLabel} terakhirmu (${withDelta.officialTimeLabel}) membaik ${diffStr} lebih cepat dibanding lomba sebelumnya di jarak yang sama.`;
      } else if (withDelta.deltaVsPreviousSec > 2) {
        pbTrendSummary = `Lomba ${withDelta.distanceLabel} terakhirmu (${withDelta.officialTimeLabel}) ${diffStr} lebih lambat dari lomba sebelumnya — faktor cuaca, rute, dan pemulihan ikut berperan.`;
      } else {
        pbTrendSummary = `Catatan ${withDelta.distanceLabel} terakhirmu (${withDelta.officialTimeLabel}) konsisten setara dengan lomba sebelumnya.`;
      }
    } else {
      const recordedPrs = personalRecords.filter((p) => p.bestTimeS !== null);
      pbTrendSummary = `${reports.length} lomba tercatat di berbagai jarak (${recordedPrs.length} kategori Rekor Pribadi terdeteksi dari jam tangan).`;
    }
  }

  return {
    totalRaces: reports.length,
    furthestKm,
    latestRaceDateIso,
    pbTrendSummary,
  };
}

/**
 * Matches a manually logged race (date + distance) against synced smartwatch activities
 * on the same local calendar date to recover objective heart rate, elevation, and splits.
 */
export function findMatchingWatchActivityForRace(options: {
  targetDateIso: string;
  targetDistanceM: number;
  candidates: RaceActivityWithRaw[];
  timezone?: string;
}): RaceActivityWithRaw | null {
  const tz = options.timezone ?? "Asia/Jakarta";
  const maxDistanceDeltaM = Math.max(1_500, options.targetDistanceM * 0.25);

  let best: RaceActivityWithRaw | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;

  for (const act of options.candidates) {
    if (act.provider === "manual") continue;
    if (act.distanceM < 2_500 || act.movingTimeS < 300) continue;

    const actLocalDate = formatTimestampDateInTimezone(act.startedAt, tz);
    if (actLocalDate !== options.targetDateIso) continue;

    const delta = Math.abs(act.distanceM - options.targetDistanceM);
    if (delta <= maxDistanceDeltaM && delta < bestDelta) {
      best = act;
      bestDelta = delta;
    }
  }

  return best;
}

/**
 * Enriches manually entered race rows with synced smartwatch heart rate, elevation gain,
 * aerobic decoupling, and split telemetry from the corresponding watch recording.
 */
export function enrichManualRaceEntriesWithWatchTelemetry(
  activities: RaceActivityWithRaw[],
  timezone = "Asia/Jakarta",
): RaceActivityWithRaw[] {
  const watchPool = activities.filter((a) => a.provider !== "manual");
  if (watchPool.length === 0) return activities;

  return activities.map((act) => {
    if (act.provider !== "manual" || !act.isRaceFlag) return act;
    const needsEnrichment =
      act.avgHr === null || act.elevationM === null || !act.telemetrySummary;
    if (!needsEnrichment) return act;

    const targetDateIso = formatTimestampDateInTimezone(
      act.startedAt,
      timezone,
    );
    const match = findMatchingWatchActivityForRace({
      targetDateIso,
      targetDistanceM: act.distanceM,
      candidates: watchPool,
      timezone,
    });
    if (!match) return act;

    return {
      ...act,
      avgHr: act.avgHr ?? match.avgHr,
      elevationM: act.elevationM ?? match.elevationM,
      aerobicDecouplingPct:
        act.aerobicDecouplingPct ?? match.aerobicDecouplingPct,
      telemetrySummary: act.telemetrySummary ?? match.telemetrySummary,
    };
  });
}

export function listWatchRaceCandidates(
  activities: RaceActivityWithRaw[],
  sessions: DbSessionRow[],
  timezone = "Asia/Jakarta",
): WatchRaceCandidate[] {
  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const pairedWatchIds = new Set<string>();
  for (const act of activities) {
    if (act.provider === "manual" && act.isRaceFlag) {
      const targetDateIso = formatTimestampDateInTimezone(
        act.startedAt,
        timezone,
      );
      const match = findMatchingWatchActivityForRace({
        targetDateIso,
        targetDistanceM: act.distanceM,
        candidates: activities,
        timezone,
      });
      if (match) pairedWatchIds.add(match.id);
    }
  }

  return [...activities]
    .filter((act) => {
      if (act.provider === "manual") return false;
      if (pairedWatchIds.has(act.id)) return false;
      if (act.distanceM < 3_000 || act.movingTimeS < 300) return false;
      const matched = act.matchedSessionId
        ? sessionMap.get(act.matchedSessionId)
        : undefined;
      if (matched?.type === "race" || act.isRaceFlag) return false;
      const pace = act.movingTimeS / (act.distanceM / 1000);
      return pace >= MIN_VALID_PACE_SEC_KM;
    })
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 40)
    .map((act) => {
      const paceSec = Math.round(act.movingTimeS / (act.distanceM / 1000));
      return {
        activityId: act.id,
        dateIso: formatTimestampDateInTimezone(act.startedAt, timezone),
        distanceM: act.distanceM,
        distanceKm: Math.round((act.distanceM / 1000) * 10) / 10,
        distanceLabel: resolveDistanceLabel(act.distanceM),
        movingTimeS: act.movingTimeS,
        durationLabel: formatTimeHmsId(act.movingTimeS),
        paceLabel: formatPaceSecPerKmId(paceSec),
        avgHr: sanitizeObservedHeartRate(act.avgHr),
        elevationM:
          typeof act.elevationM === "number" && act.elevationM > 0
            ? Math.round(act.elevationM)
            : null,
        provider: act.provider,
      };
    });
}

export interface PersonalRecordItem {
  distanceKey: "5K" | "10K" | "21K";
  targetMeters: number;
  bestTimeS: number | null;
  bestTimeLabel: string;
  paceLabel: string;
  achievedDateIso: string | null;
  sourceLabel: string | null;
  provider: string | null;
}

const PR_TARGETS: ReadonlyArray<{
  key: PersonalRecordItem["distanceKey"];
  meters: number;
  segmentField: "d5kS" | "d10kS" | "d21kS";
}> = [
  { key: "5K", meters: 5_000, segmentField: "d5kS" },
  { key: "10K", meters: 10_000, segmentField: "d10kS" },
  { key: "21K", meters: 21_097, segmentField: "d21kS" },
];

const MIN_VALID_PACE_SEC_KM = 150; // < 2:30/km rejected as impossible GPS spike

/**
 * FR-44: Extracts verified 5K, 10K, and 21K Personal Records from continuous segments
 * or full qualifying runs, rejecting impossible pace spikes (< 2:30/km).
 * Purely informational: zero XP, zero tiered badges, zero confetti.
 */
export function computePersonalRecords(options: {
  activities: RaceActivityWithRaw[];
  timezone?: string;
}): PersonalRecordItem[] {
  const tz = options.timezone ?? "Asia/Jakarta";
  return PR_TARGETS.map((target) => {
    let bestTimeS: number | null = null;
    let achievedDateIso: string | null = null;
    let sourceLabel: string | null = null;
    let provider: string | null = null;

    for (const act of options.activities) {
      if (act.distanceM <= 0 || act.movingTimeS <= 0) continue;
      if (act.telemetrySummary?.hasImpossiblePaceSpike) continue;

      const avgPaceSecKm = act.movingTimeS / (act.distanceM / 1000);
      if (avgPaceSecKm < MIN_VALID_PACE_SEC_KM) continue;

      const actLocalDateIso = formatTimestampDateInTimezone(act.startedAt, tz);

      const segTimeS = act.telemetrySummary?.bestEfforts?.[target.segmentField];
      if (typeof segTimeS === "number" && segTimeS > 0) {
        const segPace = segTimeS / (target.meters / 1000);
        if (
          segPace >= MIN_VALID_PACE_SEC_KM &&
          (bestTimeS === null || segTimeS < bestTimeS)
        ) {
          bestTimeS = segTimeS;
          achievedDateIso = actLocalDateIso;
          sourceLabel = "Segmen berkelanjutan";
          provider = act.provider;
        }
      }

      // Full-run distance tolerance (within 99%..106% of target race distance)
      if (
        act.distanceM >= target.meters * 0.99 &&
        act.distanceM <= target.meters * 1.06
      ) {
        const normalizedTimeS = Math.round(
          (act.movingTimeS / act.distanceM) * target.meters,
        );
        const fullPace = normalizedTimeS / (target.meters / 1000);
        if (
          fullPace >= MIN_VALID_PACE_SEC_KM &&
          (bestTimeS === null || normalizedTimeS < bestTimeS)
        ) {
          bestTimeS = normalizedTimeS;
          achievedDateIso = actLocalDateIso;
          sourceLabel = "Lari penuh";
          provider = act.provider;
        }
      } else if (!segTimeS && act.distanceM > target.meters * 1.06) {
        // Fallback upper bound when a longer run lacks stream best-efforts:
        // running e.g. 10.3 km at 6:22/km mathematically guarantees >=1 5K segment at <= 6:22/km
        const impliedSegmentTimeS = Math.round(
          (act.movingTimeS / act.distanceM) * target.meters,
        );
        const impliedPace = impliedSegmentTimeS / (target.meters / 1000);
        if (
          impliedPace >= MIN_VALID_PACE_SEC_KM &&
          (bestTimeS === null || impliedSegmentTimeS < bestTimeS)
        ) {
          bestTimeS = impliedSegmentTimeS;
          achievedDateIso = actLocalDateIso;
          sourceLabel = "Rata-rata lari lebih panjang";
          provider = act.provider;
        }
      }
    }

    const bestPaceSecKm =
      bestTimeS !== null
        ? Math.round(bestTimeS / (target.meters / 1000))
        : null;

    return {
      distanceKey: target.key,
      targetMeters: target.meters,
      bestTimeS,
      bestTimeLabel: bestTimeS !== null ? formatTimeHmsId(bestTimeS) : "—",
      paceLabel:
        bestPaceSecKm !== null ? formatPaceSecPerKmId(bestPaceSecKm) : "—",
      achievedDateIso,
      sourceLabel,
      provider,
    };
  });
}

export function isRunningReportCandidate(sessionType: SessionType): boolean {
  return isRunningSessionType(sessionType);
}
