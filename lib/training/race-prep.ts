import {
  isRunningSessionType,
  type DbPlanWeekRow,
  type DbSessionRow,
} from "@/lib/training/dashboard";
import { diffDaysIso } from "@/lib/training/date";
import { findIndonesianEventByName } from "@/lib/training/indonesia-events";
import {
  buildRaceDayPlan,
  type RaceDayPlan,
} from "@/lib/training/race-planner";
import type {
  HeartRateRange,
  RaceSurface,
  SecondaryRaceInput,
  TrainingPhase,
} from "@/types/training";

export interface PersistedChecklistRow {
  raceKey: string;
  itemKey: string;
  completed: boolean;
  completedAt: string | null;
}

export interface RacePrepChecklistItem {
  itemKey: string;
  dayWindow: string;
  task: string;
  completed: boolean;
  completedAt: string | null;
}

export interface RacePrepEntry {
  raceKey: string;
  role: "main" | "secondary";
  priorityLabel: string;
  eventName: string;
  raceDate: string | null;
  daysRemaining: number | null;
  dateStatus: "missing" | "future" | "today" | "past";
  distanceM: number;
  distanceLabel: string;
  surface: RaceSurface;
  elevationGainM: number | null;
  maxAltitudeM: number | null;
  targetTimeS: number | null;
  currentPhase: TrainingPhase | null;
  taperSummary: {
    hasTaper: boolean;
    taperWeeksCount: number;
    taperStartWeekIndex: number | null;
    peakTargetKm: number | null;
    finalWeekTargetKm: number | null;
    reductionPct: number | null;
  };
  readinessSummary: {
    adherencePct: number;
    completedRuns: number;
    elapsedRuns: number;
    longestVerifiedKm: number | null;
    distanceCoveragePct: number | null;
    narrative: string;
    missingDataNotes: string[];
  };
  catalogFreshness: {
    matchedCatalogName: string | null;
    lastVerified: string | null;
    isStaleOrCustom: boolean;
    notice: string;
  };
  racePlan: RaceDayPlan;
  checklist: RacePrepChecklistItem[];
}

function formatDistanceLabel(distanceM: number): string {
  const km = Math.round((distanceM / 1000) * 10) / 10;
  if (distanceM === 21_097 || Math.abs(km - 21.1) < 0.2) {
    return "Half Marathon (21,1 km)";
  }
  if (distanceM === 42_195 || Math.abs(km - 42.2) < 0.2) {
    return "Marathon (42,2 km)";
  }
  return `${km.toFixed(1).replace(".", ",")} km`;
}

function estimatePlannedRaceDurationS(
  distanceM: number,
  surface: RaceSurface,
  targetTimeS?: number | null,
): number {
  if (typeof targetTimeS === "number" && targetTimeS > 0) return targetTimeS;
  const paceSecPerKm = surface === "trail" ? 510 : 390;
  return Math.round((distanceM / 1000) * paceSecPerKm);
}

/**
 * FR-63: Builds unified Race Countdown & Preparation records across main A-Race
 * and secondary B/C-Races, reusing FR-51/FR-52 buildRaceDayPlan(), catalog
 * freshness metadata, descriptive readiness, taper details, and persisted checklists.
 */
export function buildRacePreparationHub(options: {
  todayIso: string;
  goal: {
    id: string;
    distanceM: number;
    raceDate: string | null;
    targetTimeS: number | null;
    surface: RaceSurface;
    eventName: string | null;
    elevationGainM: number | null;
    maxAltitudeM: number | null;
    secondaryRaces: SecondaryRaceInput[];
  } | null;
  weeks: DbPlanWeekRow[];
  sessions: DbSessionRow[];
  longestVerifiedRunM: number | null;
  predictedExpectedS?: number | null;
  targetHr?: HeartRateRange | null;
  checklists: PersistedChecklistRow[];
}): {
  goalId: string | null;
  races: RacePrepEntry[];
} {
  const { goal, weeks, sessions, todayIso } = options;
  if (!goal) {
    return { goalId: null, races: [] };
  }

  // Adherence strictly up to todayIso
  const elapsedRunning = sessions.filter(
    (s) =>
      s.date <= todayIso &&
      isRunningSessionType(s.type) &&
      s.status !== "skipped",
  );
  const completedRuns = elapsedRunning.filter(
    (s) => s.status === "completed",
  ).length;
  const adherencePct =
    elapsedRunning.length > 0
      ? Math.round((completedRuns / elapsedRunning.length) * 100)
      : 0;

  // Identify current plan phase based on todayIso session or latest active week
  const todaySession = sessions.find((s) => s.date >= todayIso);
  const currentWeek =
    (todaySession
      ? weeks.find((w) => w.id === todaySession.planWeekId)
      : undefined) ??
    weeks[weeks.length - 1] ??
    null;

  // Compute taper schedule details from plan_weeks
  const taperWeeks = weeks.filter((w) => w.phase === "taper");
  const preTaperPeakKm = weeks
    .filter((w) => w.phase === "build" || w.phase === "peak")
    .reduce((max, w) => (w.targetKm > max ? w.targetKm : max), 0);
  const finalWeekKm =
    taperWeeks.length > 0 ? taperWeeks[taperWeeks.length - 1]!.targetKm : null;
  const reductionPct =
    preTaperPeakKm > 0 && finalWeekKm !== null && finalWeekKm < preTaperPeakKm
      ? Math.round(((preTaperPeakKm - finalWeekKm) / preTaperPeakKm) * 100)
      : null;

  const checklistByCompositeKey = new Map<string, PersistedChecklistRow>();
  for (const row of options.checklists) {
    checklistByCompositeKey.set(`${row.raceKey}::${row.itemKey}`, row);
  }

  const buildSingleEntry = (params: {
    raceKey: string;
    role: "main" | "secondary";
    priorityLabel: string;
    eventName: string;
    raceDate: string | null;
    distanceM: number;
    surface: RaceSurface;
    elevationGainM: number | null;
    maxAltitudeM: number | null;
    targetTimeS: number | null;
  }): RacePrepEntry => {
    const daysRemaining = params.raceDate
      ? diffDaysIso(todayIso, params.raceDate)
      : null;

    const dateStatus: RacePrepEntry["dateStatus"] =
      daysRemaining === null
        ? "missing"
        : daysRemaining > 0
          ? "future"
          : daysRemaining === 0
            ? "today"
            : "past";

    const longestKm =
      options.longestVerifiedRunM && options.longestVerifiedRunM > 0
        ? Math.round((options.longestVerifiedRunM / 1000) * 10) / 10
        : null;
    const raceKm = Math.max(1, params.distanceM / 1000);
    const distanceCoveragePct =
      longestKm !== null
        ? Math.min(100, Math.round((longestKm / raceKm) * 100))
        : null;

    const missingDataNotes: string[] = [];
    if (!params.raceDate) {
      missingDataNotes.push(
        "Tanggal lomba belum ditetapkan — tambahkan tanggal di Edit Target untuk mengaktifkan hitung mundur dan fase taper.",
      );
    }
    if (longestKm === null) {
      missingDataNotes.push(
        "Belum ada rekaman jarak lari terpanjang untuk perbandingan cakupan jarak lomba.",
      );
    }

    const narrative =
      elapsedRunning.length === 0
        ? "Jadwal baru dimulai; belum ada sesi berlalu untuk menilai kepatuhan latihan. Deskripsi kesiapan tidak menjanjikan waktu finis atau kelayakan medis."
        : `Kepatuhan sesi lari hingga hari ini ${adherencePct}% (${completedRuns} dari ${elapsedRunning.length} sesi).${longestKm !== null ? ` Lari terjauh tercatat ${longestKm.toFixed(1).replace(".", ",")} km (${distanceCoveragePct}% dari jarak lomba).` : ""} Ringkasan ini bersifat deskriptif, bukan jaminan waktu finis atau izin medis.`;

    const catalogMatch = findIndonesianEventByName(params.eventName);
    let catalogStale = !catalogMatch;
    let freshnessNotice = catalogMatch
      ? `Terdaftar dari katalog (${catalogMatch.lastVerified}). Tetap cek pengumuman terbaru penyelenggara.`
      : "Event kustom atau belum terhubung katalog — verifikasi jarak, elevasi, dan batas waktu di situs resmi penyelenggara.";

    if (catalogMatch?.lastVerified) {
      const ageDays = diffDaysIso(catalogMatch.lastVerified, todayIso);
      if (ageDays > 90) {
        catalogStale = true;
        freshnessNotice = `Data katalog terakhir diperiksa ${catalogMatch.lastVerified} (>90 hari lalu). Periksa pembaruan resmi penyelenggara.`;
      }
    }

    const racePlan = buildRaceDayPlan({
      distanceM: params.distanceM,
      plannedDurationS: estimatePlannedRaceDurationS(
        params.distanceM,
        params.surface,
        params.targetTimeS,
      ),
      surface: params.surface,
      elevationGainM: params.elevationGainM,
      maxAltitudeM: params.maxAltitudeM,
      targetTimeS: params.targetTimeS,
      predictedExpectedS:
        params.role === "main" ? (options.predictedExpectedS ?? null) : null,
      targetHr: options.targetHr ?? null,
      isHardRace: params.priorityLabel !== "Lomba Santai",
    });

    // Combine FR-51 H-7 checklist items + optional mandatory gear check for Trail
    const checklist: RacePrepChecklistItem[] = racePlan.prepChecklist.map(
      (c, idx) => {
        const itemKey = `prep_${idx}_${c.window}`;
        const saved = checklistByCompositeKey.get(
          `${params.raceKey}::${itemKey}`,
        );
        return {
          itemKey,
          dayWindow: c.window,
          task: c.text,
          completed: saved?.completed ?? false,
          completedAt: saved?.completedAt ?? null,
        };
      },
    );

    if (params.surface === "trail" && racePlan.trailGear.length > 0) {
      const gearKey = "prep_trail_mandatory_gear";
      const savedGear = checklistByCompositeKey.get(
        `${params.raceKey}::${gearKey}`,
      );
      checklist.push({
        itemKey: gearKey,
        dayWindow: "Wajib Trail",
        task: `Pastikan perlengkapan wajib penyelenggara lengkap (${racePlan.trailGear.slice(0, 3).join(", ")}, dll.).`,
        completed: savedGear?.completed ?? false,
        completedAt: savedGear?.completedAt ?? null,
      });
    }

    return {
      raceKey: params.raceKey,
      role: params.role,
      priorityLabel: params.priorityLabel,
      eventName: params.eventName,
      raceDate: params.raceDate,
      daysRemaining,
      dateStatus,
      distanceM: params.distanceM,
      distanceLabel: formatDistanceLabel(params.distanceM),
      surface: params.surface,
      elevationGainM: params.elevationGainM,
      maxAltitudeM: params.maxAltitudeM,
      targetTimeS: params.targetTimeS,
      currentPhase: currentWeek?.phase ?? null,
      taperSummary: {
        hasTaper: taperWeeks.length > 0 && params.role === "main",
        taperWeeksCount: params.role === "main" ? taperWeeks.length : 0,
        taperStartWeekIndex:
          params.role === "main" && taperWeeks.length > 0
            ? taperWeeks[0]!.weekIndex
            : null,
        peakTargetKm: preTaperPeakKm > 0 ? preTaperPeakKm : null,
        finalWeekTargetKm: finalWeekKm,
        reductionPct,
      },
      readinessSummary: {
        adherencePct,
        completedRuns,
        elapsedRuns: elapsedRunning.length,
        longestVerifiedKm: longestKm,
        distanceCoveragePct,
        narrative,
        missingDataNotes,
      },
      catalogFreshness: {
        matchedCatalogName: catalogMatch?.name ?? null,
        lastVerified: catalogMatch?.lastVerified ?? null,
        isStaleOrCustom: catalogStale,
        notice: freshnessNotice,
      },
      racePlan,
      checklist,
    };
  };

  const races: RacePrepEntry[] = [
    buildSingleEntry({
      raceKey: `main:${goal.id}`,
      role: "main",
      priorityLabel: "Lomba Utama",
      eventName: goal.eventName ?? formatDistanceLabel(goal.distanceM),
      raceDate: goal.raceDate,
      distanceM: goal.distanceM,
      surface: goal.surface,
      elevationGainM: goal.elevationGainM,
      maxAltitudeM: goal.maxAltitudeM,
      targetTimeS: goal.targetTimeS,
    }),
  ];

  const sortedSecondary = [...goal.secondaryRaces].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  for (const sr of sortedSecondary) {
    races.push(
      buildSingleEntry({
        raceKey: `secondary:${sr.date}:${sr.name.toLowerCase().slice(0, 32)}`,
        role: "secondary",
        priorityLabel:
          sr.priority === "tune_up" ? "Lomba Uji Coba" : "Lomba Santai",
        eventName: sr.name,
        raceDate: sr.date,
        distanceM: sr.distanceM,
        surface: sr.surface ?? "road",
        elevationGainM: sr.elevationGainM ?? null,
        maxAltitudeM: sr.maxAltitudeM ?? null,
        targetTimeS: null,
      }),
    );
  }

  return { goalId: goal.id, races };
}
