import { z } from "zod";
import { diffDaysIso } from "@/lib/training/date";
import type {
  CustomHeartRateZones,
  HeartRateRange,
  HrZonesSource,
  PaceRange,
  PaceZoneKey,
  RacePrediction,
  SessionType,
  TrainingGuidanceMode,
  TrainingZones,
  TropicalAdjustment,
} from "@/types/training";

const MIN_VDOT = 18;
const MAX_VDOT = 85;

/**
 * Jack Daniels & Jimmy Gilbert (1979) VDOT calculation from a race or time trial.
 * Pure function: accepts distance in meters and elapsed time in seconds.
 */
export function calculateVdot(distanceM: number, timeS: number): number {
  if (!Number.isFinite(distanceM) || distanceM < 800 || distanceM > 100_000) {
    throw new Error("Jarak lomba/tes harus antara 800 m hingga 100 km.");
  }
  if (!Number.isFinite(timeS) || timeS <= 0) {
    throw new Error("Waktu tempuh harus lebih dari 0 detik.");
  }

  const timeMin = timeS / 60;
  const velocityMPerMin = distanceM / timeMin;

  const vo2 =
    -4.6 +
    0.182258 * velocityMPerMin +
    0.000104 * velocityMPerMin * velocityMPerMin;

  const pctVo2Max =
    0.8 +
    0.1894393 * Math.exp(-0.012778 * timeMin) +
    0.2989558 * Math.exp(-0.1932605 * timeMin);

  const rawVdot = vo2 / pctVo2Max;
  const clamped = Math.min(MAX_VDOT, Math.max(MIN_VDOT, rawVdot));
  return Math.round(clamped * 100) / 100;
}

/**
 * Solves Jack Daniels velocity (m/min) for a target VO2 (ml/kg/min),
 * returning pace in seconds per kilometer.
 */
function secPerKmFromVo2(targetVo2: number): number {
  const a = 0.000104;
  const b = 0.182258;
  const c = -(targetVo2 + 4.6);
  const discriminant = b * b - 4 * a * c;
  const velocityMPerMin = (-b + Math.sqrt(Math.max(0, discriminant))) / (2 * a);
  return Math.round(60_000 / velocityMPerMin);
}

/**
 * Derives 5 Daniels training pace zones from a known VDOT score.
 */
export function deriveTrainingZonesFromVdot(
  vdot: number,
  source: "vdot" | "target_estimate" = "vdot",
): TrainingZones {
  const safeVdot = Math.min(MAX_VDOT, Math.max(MIN_VDOT, vdot));

  const zones: Record<PaceZoneKey, PaceRange> = {
    easy: {
      fastSecPerKm: secPerKmFromVo2(safeVdot * 0.74),
      slowSecPerKm: secPerKmFromVo2(safeVdot * 0.62),
      targetRpe: [2, 4],
      label: "Easy / Recovery",
      purpose: "Fondasi aerobik, kapilerisasi, dan pemulihan aktif.",
    },
    marathon: {
      fastSecPerKm: secPerKmFromVo2(safeVdot * 0.84),
      slowSecPerKm: secPerKmFromVo2(safeVdot * 0.79),
      targetRpe: [5, 6],
      label: "Steady / Marathon",
      purpose: "Ketahanan aerobik stabil pada upaya nyaman-tegas.",
    },
    threshold: {
      fastSecPerKm: secPerKmFromVo2(safeVdot * 0.89),
      slowSecPerKm: secPerKmFromVo2(safeVdot * 0.86),
      targetRpe: [7, 7],
      label: "Tempo / Threshold",
      purpose: "Meningkatkan ambang laktat dan daya tahan kecepatan.",
    },
    interval: {
      fastSecPerKm: secPerKmFromVo2(safeVdot * 1.0),
      slowSecPerKm: secPerKmFromVo2(safeVdot * 0.96),
      targetRpe: [8, 9],
      label: "Interval VO2max",
      purpose: "Mendorong kapasitas aerobik puncak (VO2max).",
    },
    repetition: {
      fastSecPerKm: secPerKmFromVo2(safeVdot * 1.1),
      slowSecPerKm: secPerKmFromVo2(safeVdot * 1.05),
      targetRpe: [8, 9],
      label: "Repetition / Strides",
      purpose: "Ekonomi lari, koordinasi neuromuskular, dan efisiensi langkah.",
    },
  };

  return {
    source,
    vdot: Math.round(safeVdot * 100) / 100,
    zones,
  };
}

/**
 * Conservative RPE-first fallback when the runner has no recent race or test data.
 * Placeholder pace bounds remain conservative until 2-3 weeks of calibration.
 */
export function getRpeFallbackZones(): TrainingZones {
  return {
    source: "rpe_fallback",
    vdot: null,
    zones: {
      easy: {
        fastSecPerKm: 420, // 7:00/km
        slowSecPerKm: 480, // 8:00/km
        targetRpe: [2, 4],
        label: "Easy / Talk Test",
        purpose: "Bisa mengobrol kalimat penuh tanpa terengah-engah.",
      },
      marathon: {
        fastSecPerKm: 390,
        slowSecPerKm: 420,
        targetRpe: [5, 6],
        label: "Steady / Nyaman-Tegas",
        purpose: "Usaha terukur, masih bisa berbicara kalimat pendek.",
      },
      threshold: {
        fastSecPerKm: 360,
        slowSecPerKm: 385,
        targetRpe: [7, 7],
        label: "Tempo / Ambang",
        purpose: "Nyaman-keras, hanya mampu mengucapkan beberapa kata.",
      },
      interval: {
        fastSecPerKm: 330,
        slowSecPerKm: 355,
        targetRpe: [8, 9],
        label: "Interval",
        purpose: "Upaya keras terkontrol dengan jeda pemulihan jog.",
      },
      repetition: {
        fastSecPerKm: 305,
        slowSecPerKm: 325,
        targetRpe: [8, 9],
        label: "Strides / Ekonomi",
        purpose: "Cepat, rileks, durasi singkat dengan pemulihan penuh.",
      },
    },
  };
}

export interface ResolveZonesOptions {
  recentRace?: { distanceM: number; timeS: number };
  goal?: { distanceM: number; targetTimeS?: number };
  hrMax?: number;
  hrRest?: number;
  customHrZones?: CustomHeartRateZones;
  hrZonesSource?: HrZonesSource;
  easyPaceSecPerKm?: number;
  guidanceMode?: TrainingGuidanceMode;
}

const heartRateRangeSchema = z.object({
  zoneNumber: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  minBpm: z.number().int().min(60).max(225),
  maxBpm: z.number().int().min(65).max(230),
});

export const customHeartRateZonesSchema = z.object({
  easy: heartRateRangeSchema,
  marathon: heartRateRangeSchema,
  threshold: heartRateRangeSchema,
  interval: heartRateRangeSchema,
  repetition: heartRateRangeSchema.optional(),
});

export function parseCustomHeartRateZones(
  raw: unknown,
): CustomHeartRateZones | undefined {
  const parsed = customHeartRateZonesSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const z2 = parsed.data;
  if (
    z2.easy.minBpm >= z2.easy.maxBpm ||
    z2.marathon.minBpm >= z2.marathon.maxBpm ||
    z2.threshold.minBpm >= z2.threshold.maxBpm ||
    z2.interval.minBpm >= z2.interval.maxBpm
  ) {
    return undefined;
  }
  return z2;
}

/**
 * Pure Karvonen Heart Rate Reserve (HRR) 5-zone calculator for running.
 * Keeps Zone 2 Easy strictly aerobic (60-72% HRR) so tropical runners do not
 * turn Easy Runs into threshold efforts.
 */
export function computeHeartRateZones(options?: {
  hrMax?: number;
  hrRest?: number;
}): {
  hrMax: number;
  hrRest: number;
  zones: CustomHeartRateZones;
} {
  const hrMax = Math.round(Math.min(225, Math.max(130, options?.hrMax ?? 190)));
  const rawRest = Math.round(
    Math.min(110, Math.max(35, options?.hrRest ?? 58)),
  );
  const hrRest = Math.min(rawRest, hrMax - 40);
  const reserve = hrMax - hrRest;

  const hrr = (pct: number) => Math.round(hrRest + pct * reserve);

  return {
    hrMax,
    hrRest,
    zones: {
      easy: { zoneNumber: 2, minBpm: hrr(0.6), maxBpm: hrr(0.72) },
      marathon: { zoneNumber: 3, minBpm: hrr(0.73), maxBpm: hrr(0.81) },
      threshold: { zoneNumber: 4, minBpm: hrr(0.82), maxBpm: hrr(0.89) },
      interval: { zoneNumber: 5, minBpm: hrr(0.9), maxBpm: hrr(0.96) },
      repetition: { zoneNumber: 5, minBpm: hrr(0.9), maxBpm: hrr(0.98) },
    },
  };
}

/**
 * Maps smartwatch HR upper bounds (5-zone Garmin/COROS/Polar or 7-zone Friel/Intervals.icu)
 * or LTHR into Cadenza's running training intensity buckets cleanly.
 */
export function mapWatchHrZonesToTrainingZones(options: {
  hrZones?: number[] | null;
  maxHr?: number | null;
  lthr?: number | null;
  restingHr?: number | null;
}): {
  hrMax: number;
  hrRest: number;
  zones: CustomHeartRateZones;
  isWatchDerived: boolean;
} {
  const cleanBounds = Array.from(
    new Set(
      (options.hrZones ?? [])
        .filter((v) => Number.isFinite(v) && v >= 70 && v <= 230)
        .map((v) => Math.round(v)),
    ),
  ).sort((a, b) => a - b);

  const fallbackMax =
    cleanBounds.length >= 4 ? cleanBounds[cleanBounds.length - 1] : 190;
  const hrMax = Math.round(
    Math.min(225, Math.max(130, options.maxHr ?? fallbackMax ?? 190)),
  );
  const rawRest = Math.round(
    Math.min(110, Math.max(35, options.restingHr ?? 58)),
  );
  const hrRest = Math.min(rawRest, hrMax - 40);

  // Case 1: 7-zone Friel / Intervals.icu model [Z1, Z2, Z3, Z4(Sub), Z5a(Super), Z5b, Z5c]
  if (cleanBounds.length >= 7) {
    const [z1, z2, z3, , z5a, , z5c] = cleanBounds;
    const z4Max = Math.max(z3 + 2, z5a);
    const z5Max = Math.max(hrMax, z5c ?? hrMax);
    return {
      hrMax,
      hrRest,
      isWatchDerived: true,
      zones: {
        easy: { zoneNumber: 2, minBpm: z1 + 1, maxBpm: Math.max(z1 + 2, z2) },
        marathon: {
          zoneNumber: 3,
          minBpm: z2 + 1,
          maxBpm: Math.max(z2 + 2, z3),
        },
        threshold: { zoneNumber: 4, minBpm: z3 + 1, maxBpm: z4Max },
        interval: {
          zoneNumber: 5,
          minBpm: z4Max + 1,
          maxBpm: Math.max(z4Max + 2, z5Max),
        },
        repetition: {
          zoneNumber: 5,
          minBpm: z4Max + 1,
          maxBpm: Math.max(z4Max + 2, z5Max),
        },
      },
    };
  }

  // Case 2: Standard 5-zone smartwatch array [Z1, Z2, Z3, Z4, Z5] (Garmin / COROS / Polar)
  if (cleanBounds.length >= 5) {
    const [z1, z2, z3, z4, z5] = cleanBounds;
    const top = Math.max(hrMax, z5);
    return {
      hrMax,
      hrRest,
      isWatchDerived: true,
      zones: {
        easy: { zoneNumber: 2, minBpm: z1 + 1, maxBpm: Math.max(z1 + 2, z2) },
        marathon: {
          zoneNumber: 3,
          minBpm: z2 + 1,
          maxBpm: Math.max(z2 + 2, z3),
        },
        threshold: {
          zoneNumber: 4,
          minBpm: z3 + 1,
          maxBpm: Math.max(z3 + 2, z4),
        },
        interval: {
          zoneNumber: 5,
          minBpm: z4 + 1,
          maxBpm: Math.max(z4 + 2, top),
        },
        repetition: {
          zoneNumber: 5,
          minBpm: z4 + 1,
          maxBpm: Math.max(z4 + 2, top),
        },
      },
    };
  }

  // Case 3: Lactate Threshold HR (LTHR) configured on watch without zone array
  if (
    typeof options.lthr === "number" &&
    Number.isFinite(options.lthr) &&
    options.lthr >= 110 &&
    options.lthr <= 205
  ) {
    const lt = Math.round(options.lthr);
    const z2Min = Math.round(lt * 0.81);
    const z2Max = Math.max(z2Min + 2, Math.round(lt * 0.89));
    const z3Max = Math.max(z2Max + 2, Math.round(lt * 0.94));
    const z4Max = Math.max(z3Max + 2, lt);
    const z5Max = Math.max(hrMax, z4Max + 10);
    return {
      hrMax,
      hrRest,
      isWatchDerived: true,
      zones: {
        easy: { zoneNumber: 2, minBpm: z2Min, maxBpm: z2Max },
        marathon: { zoneNumber: 3, minBpm: z2Max + 1, maxBpm: z3Max },
        threshold: { zoneNumber: 4, minBpm: z3Max + 1, maxBpm: z4Max },
        interval: { zoneNumber: 5, minBpm: z4Max + 1, maxBpm: z5Max },
        repetition: { zoneNumber: 5, minBpm: z4Max + 1, maxBpm: z5Max },
      },
    };
  }

  const fallback = computeHeartRateZones({ hrMax, hrRest });
  return {
    ...fallback,
    isWatchDerived: false,
  };
}

export function getSessionHeartRateTarget(
  sessionType: SessionType,
  zones: TrainingZones,
): HeartRateRange | null {
  switch (sessionType) {
    case "easy":
    case "recovery":
    case "long_run":
      return zones.zones.easy.targetHr ?? null;
    case "race":
      return zones.zones.marathon.targetHr ?? null;
    case "tempo":
      return zones.zones.threshold.targetHr ?? null;
    case "interval":
    case "hill_strides":
      return zones.zones.interval.targetHr ?? null;
    default:
      return null;
  }
}

/**
 * Resolves training zones with priority:
 * 1. Recent race/test VDOT
 * 2. Conservative target-time VDOT estimate (reduced 3% to avoid overtraining)
 * 3. RPE + Talk Test fallback
 * Attaches user's smartwatch HR zones (or custom/estimated fallback) and honors personal
 * Easy Pace calibration when a runner's real Zone 2 pace is slower than theoretical VDOT easy pace.
 */
export function resolveTrainingZones(
  options: ResolveZonesOptions,
): TrainingZones {
  let base: TrainingZones;
  if (options.recentRace) {
    const vdot = calculateVdot(
      options.recentRace.distanceM,
      options.recentRace.timeS,
    );
    base = deriveTrainingZonesFromVdot(vdot, "vdot");
  } else if (options.goal?.targetTimeS && options.goal.distanceM >= 800) {
    const rawTargetVdot = calculateVdot(
      options.goal.distanceM,
      options.goal.targetTimeS,
    );
    // Conservative 3% buffer so an aspirational goal does not prescribe dangerous paces
    const conservativeVdot = Math.max(MIN_VDOT, rawTargetVdot * 0.97);
    base = deriveTrainingZonesFromVdot(conservativeVdot, "target_estimate");
  } else {
    base = getRpeFallbackZones();
  }

  const hrModel = computeHeartRateZones({
    hrMax: options.hrMax,
    hrRest: options.hrRest,
  });

  const activeHrZones = options.customHrZones ?? hrModel.zones;
  const hrZonesSource: HrZonesSource = options.customHrZones
    ? (options.hrZonesSource ?? "custom")
    : "estimated";

  const calibratedZones: Record<PaceZoneKey, PaceRange> = {
    easy: { ...base.zones.easy, targetHr: activeHrZones.easy },
    marathon: { ...base.zones.marathon, targetHr: activeHrZones.marathon },
    threshold: { ...base.zones.threshold, targetHr: activeHrZones.threshold },
    interval: { ...base.zones.interval, targetHr: activeHrZones.interval },
    repetition: {
      ...base.zones.repetition,
      targetHr: activeHrZones.repetition ?? activeHrZones.interval,
    },
  };

  let easyPaceCalibrated = false;
  if (
    typeof options.easyPaceSecPerKm === "number" &&
    Number.isFinite(options.easyPaceSecPerKm) &&
    options.easyPaceSecPerKm >= 210 &&
    options.easyPaceSecPerKm <= 900
  ) {
    const targetEasy = Math.round(options.easyPaceSecPerKm);
    // Honor a runner's real aerobic Zone 2 easy pace when slower than theoretical VDOT
    if (targetEasy > calibratedZones.easy.fastSecPerKm) {
      const safeFast = Math.max(
        calibratedZones.marathon.slowSecPerKm + 15,
        targetEasy - 15,
      );
      const safeSlow = Math.max(safeFast + 30, targetEasy + 30);
      calibratedZones.easy = {
        ...calibratedZones.easy,
        fastSecPerKm: safeFast,
        slowSecPerKm: safeSlow,
      };
      easyPaceCalibrated = true;
    }
  }

  return {
    ...base,
    trainingMode: options.guidanceMode ?? "heart_rate",
    hrZonesSource,
    hrMax: hrModel.hrMax,
    hrRest: hrModel.hrRest,
    easyPaceCalibrated,
    zones: calibratedZones,
  };
}

export interface RacePredictionOptions {
  knownDistanceM: number;
  knownTimeS: number;
  targetDistanceM: number;
  /** Average weekly volume (km) over the last 4 weeks — used for Marathon Vickers & Vertosick adjustment */
  weeklyKm4w?: number;
}

/**
 * Predicts race completion time as a realistic range.
 * - Uses Riegel (k = 1.06) up to Half Marathon.
 * - Uses volume-adjusted fatigue exponent (Vickers & Vertosick, 2016) for Marathon (>= 35 km)
 *   so recreational runners with lower weekly mileage are not given overly optimistic predictions.
 */
export function predictRaceTimeRange(
  options: RacePredictionOptions,
): RacePrediction {
  const { knownDistanceM, knownTimeS, targetDistanceM, weeklyKm4w } = options;

  if (knownDistanceM <= 0 || knownTimeS <= 0 || targetDistanceM <= 0) {
    throw new Error("Jarak dan waktu referensi harus bernilai positif.");
  }

  const isMarathonScale = targetDistanceM >= 35_000 && knownDistanceM < 35_000;
  let exponent = 1.06;
  let model: RacePrediction["model"] = "riegel";
  let note =
    "Estimasi rentang Riegel berdasarkan kebugaran saat ini, bukan jaminan hasil.";

  if (isMarathonScale) {
    model = "vickers_vertosick_adjusted";
    const vol = weeklyKm4w ?? 35;
    if (vol >= 70) {
      exponent = 1.06;
    } else if (vol >= 50) {
      exponent = 1.075;
    } else if (vol >= 35) {
      exponent = 1.09;
    } else if (vol >= 20) {
      exponent = 1.105;
    } else {
      exponent = 1.12;
    }
    note =
      "Estimasi Marathon dikoreksi dengan volume mingguan (Vickers & Vertosick) agar lebih realistis untuk pelari rekreasional.";
  }

  const expectedTimeS = Math.round(
    knownTimeS * Math.pow(targetDistanceM / knownDistanceM, exponent),
  );
  const optimisticTimeS = Math.round(expectedTimeS * 0.98);
  const conservativeTimeS = Math.round(
    expectedTimeS * (isMarathonScale ? 1.035 : 1.025),
  );

  return {
    targetDistanceM,
    optimisticTimeS,
    expectedTimeS,
    conservativeTimeS,
    exponentUsed: exponent,
    model,
    note,
  };
}

/**
 * Tropical heat & humidity pace adjustment based on Temp(°F) + DewPoint(°F).
 * Tailored for Indonesian tropical training conditions.
 */
export function adjustPaceForTropicalWeather(
  tempC: number,
  dewPointC: number,
): TropicalAdjustment {
  const tempF = (tempC * 9) / 5 + 32;
  const dewPointF = (dewPointC * 9) / 5 + 32;
  const heatIndexSumF = Math.round((tempF + dewPointF) * 10) / 10;

  if (heatIndexSumF <= 100) {
    return {
      tempC,
      dewPointC,
      heatIndexSumF,
      slowdownPctLow: 0,
      slowdownPctHigh: 0,
      recommendedMode: "pace",
      guidance: "Kondisi sejuk. Ikuti target pace normal.",
    };
  }
  if (heatIndexSumF <= 120) {
    return {
      tempC,
      dewPointC,
      heatIndexSumF,
      slowdownPctLow: 0.5,
      slowdownPctHigh: 2.0,
      recommendedMode: "pace",
      guidance: "Sedikit hangat. Jaga hidrasi dan ikuti target pace normal.",
    };
  }
  if (heatIndexSumF <= 140) {
    return {
      tempC,
      dewPointC,
      heatIndexSumF,
      slowdownPctLow: 2.0,
      slowdownPctHigh: 5.0,
      recommendedMode: "pace_relaxed",
      guidance: "Hangat-lembap. Longgarkan pace Easy & Tempo 2–5%.",
    };
  }
  if (heatIndexSumF <= 150) {
    return {
      tempC,
      dewPointC,
      heatIndexSumF,
      slowdownPctLow: 5.0,
      slowdownPctHigh: 7.0,
      recommendedMode: "rpe_priority",
      guidance:
        "Lembap tropis. Prioritaskan Skala Usaha dan detak jantung, lalu perlambat pace 5–7%.",
    };
  }
  if (heatIndexSumF <= 160) {
    return {
      tempC,
      dewPointC,
      heatIndexSumF,
      slowdownPctLow: 7.0,
      slowdownPctHigh: 9.5,
      recommendedMode: "rpe_priority",
      guidance:
        "Panas lembap tinggi. Pecah sesi Tempo kontinu jadi cruise intervals dan perlambat 7–9,5%.",
    };
  }

  return {
    tempC,
    dewPointC,
    heatIndexSumF,
    slowdownPctLow: 10.0,
    slowdownPctHigh: 15.0,
    recommendedMode: "rpe_priority",
    guidance:
      "Peringatan panas tropis ekstrem. Pindah jam lari ke pagi/malam, perbanyak cairan, dan ikuti Skala Usaha (perlambatan 10–15%+).",
  };
}

export function applyTropicalPaceAdjustment(
  pace: PaceRange,
  adjustment: TropicalAdjustment,
  options: { acclimatized?: boolean } = {},
): PaceRange {
  const pct = options.acclimatized
    ? adjustment.slowdownPctLow
    : adjustment.slowdownPctHigh;
  const multiplier = 1 + pct / 100;

  return {
    ...pace,
    fastSecPerKm: Math.round(pace.fastSecPerKm * multiplier),
    slowSecPerKm: Math.round(pace.slowSecPerKm * multiplier),
  };
}

/** Formats seconds/km as "5:15 /km" */
export function formatPaceSecPerKm(
  secPerKm: number,
  options: { includeUnit?: boolean } = {},
): string {
  const rounded = Math.round(secPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = String(rounded % 60).padStart(2, "0");
  return options.includeUnit ? `${mins}:${secs} /km` : `${mins}:${secs}`;
}

/**
 * Filters optical HR sensor artifacts outside plausible average running bounds (85..218 bpm).
 */
export function sanitizeObservedHeartRate(
  hr: number | null | undefined,
): number | null {
  if (typeof hr !== "number" || !Number.isFinite(hr)) return null;
  const rounded = Math.round(hr);
  if (rounded < 85 || rounded > 218) return null;
  return rounded;
}

/**
 * Estimates realistic HR max from observed average run heart rates while ignoring
 * single optical cadence-lock spikes (> 20 bpm above 85th percentile).
 */
export function estimateRealisticHrMax(
  observedHrs: Array<number | null | undefined>,
): number | undefined {
  const clean = observedHrs
    .map((hr) => sanitizeObservedHeartRate(hr))
    .filter((hr): hr is number => hr !== null && hr >= 110)
    .sort((a, b) => a - b);

  if (clean.length === 0) return undefined;

  let peakObserved = clean[clean.length - 1]!;
  if (clean.length >= 4) {
    const p85Idx = Math.min(clean.length - 2, Math.floor(clean.length * 0.85));
    const p85 = clean[p85Idx]!;
    if (peakObserved - p85 > 20) {
      peakObserved = p85;
    }
  }

  return Math.min(220, Math.max(178, peakObserved + 18));
}

export interface ZoneRecheckAdvice {
  shouldRecheck: boolean;
  daysSinceUpdate: number;
  message: string;
}

/**
 * Recommends a periodic 8-12 week pace/zone calibration check (e.g. 30-min trial or recent race)
 * while explicitly respecting user-saved custom smartwatch HR zones.
 */
export function shouldSuggestZoneRecheck(options: {
  latestCapturedAtIso: string | null | undefined;
  todayIso: string;
  hrZonesSource?: HrZonesSource;
}): ZoneRecheckAdvice {
  if (!options.latestCapturedAtIso) {
    return {
      shouldRecheck: false,
      daysSinceUpdate: 0,
      message: "",
    };
  }
  const capturedDate = options.latestCapturedAtIso.slice(0, 10);
  const days = Math.max(0, diffDaysIso(capturedDate, options.todayIso));
  if (days < 56) {
    return {
      shouldRecheck: false,
      daysSinceUpdate: days,
      message: "",
    };
  }

  const customNote =
    options.hrZonesSource === "custom"
      ? " Zona detak jantung kustom jam tanganmu tetap dijaga kecuali kamu ubah sendiri."
      : "";

  return {
    shouldRecheck: true,
    daysSinceUpdate: days,
    message: `Sudah ${Math.floor(days / 7)} minggu sejak kalibrasi terakhir. Jadwalkan tes ringan 30 menit atau catat hasil lomba terbaru untuk menyegarkan target pace dan prediksi.${customNote}`,
  };
}
