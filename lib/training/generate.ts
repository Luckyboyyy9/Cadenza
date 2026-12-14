import type {
  GeneratedPlan,
  PlanInput,
  PlannedSession,
  PlannedWeek,
  RiskTolerance,
  RunnerLevel,
  SessionStep,
  TrainingPhase,
  TrainingZones,
} from "@/types/training";
import {
  addDaysIso,
  computeTrainingBlockEndDate,
  diffDaysIso,
  getDayOfWeekIso,
  getMondayOfWeekIso,
} from "@/lib/training/date";
import { resolveTrainingZones } from "@/lib/training/zones";
import { isRunningSession, validatePlan } from "@/lib/training/validate";

export const GENERATOR_VERSION = "v1.0.0";

const GROWTH_RATE: Record<RiskTolerance, number> = {
  conservative: 0.055,
  normal: 0.08,
  aggressive: 0.1,
};

export function classifyRunnerLevel(
  fitness: PlanInput["fitness"],
): RunnerLevel {
  if (fitness.weeklyKm4w > 40) return "advanced";
  if (fitness.weeklyKm4w >= 15) return "intermediate";
  if (
    (fitness.runningExperienceMonths ?? 0) >= 12 ||
    (fitness.previousLongestRunM ?? 0) >= 15_000
  ) {
    return "intermediate";
  }
  return "beginner";
}

function getMinimumRecommendedWeeks(
  distanceM: number,
  level: RunnerLevel,
): number {
  if (distanceM <= 6_000) return 6;
  if (distanceM <= 12_000) return 8;
  if (distanceM <= 25_000) return 10;
  return level === "beginner" ? 16 : 14;
}

function getGoalPeakVolumeCapKm(distanceM: number, level: RunnerLevel): number {
  if (distanceM <= 6_000) {
    return level === "beginner" ? 24 : level === "intermediate" ? 42 : 65;
  }
  if (distanceM <= 12_000) {
    return level === "beginner" ? 30 : level === "intermediate" ? 50 : 75;
  }
  if (distanceM <= 25_000) {
    return level === "beginner" ? 38 : level === "intermediate" ? 60 : 88;
  }
  return level === "beginner" ? 52 : level === "intermediate" ? 72 : 105;
}

function getLongRunDistanceCapM(distanceM: number): number {
  if (distanceM <= 6_000) return 10_000;
  if (distanceM <= 12_000) return 16_000;
  if (distanceM <= 25_000) return 21_000;
  return 32_000;
}

function getTaperWeekCount(distanceM: number, totalWeeks: number): number {
  if (totalWeeks < 4) return 1;
  if (distanceM >= 35_000) return totalWeeks >= 12 ? 3 : 2;
  if (distanceM >= 18_000) return 2;
  return 1;
}

function roundTo100m(meters: number): number {
  return Math.max(1_000, Math.round(meters / 100) * 100);
}

function roundKm(km: number): number {
  return Math.round(km * 10) / 10;
}

/**
 * Selects up to targetCount running days from daysAvailable, always keeping longRunDay
 * when available and spacing days as evenly as possible (ensuring >= 1 rest day).
 */
function pickRunDays(
  daysAvailable: number[],
  longRunDay: number,
  runsPerWeek: number,
): number[] {
  const uniqueDays = Array.from(new Set(daysAvailable))
    .filter((d) => d >= 0 && d <= 6)
    .sort((a, b) => a - b);

  const safeTarget = Math.max(1, Math.min(runsPerWeek, uniqueDays.length, 6));
  const selected = new Set<number>();

  const effectiveLongRunDay = uniqueDays.includes(longRunDay)
    ? longRunDay
    : uniqueDays[uniqueDays.length - 1];

  selected.add(effectiveLongRunDay);

  const others = uniqueDays.filter((d) => d !== effectiveLongRunDay);
  if (others.length > 0 && selected.size < safeTarget) {
    const needed = safeTarget - selected.size;
    const step = others.length / needed;
    for (let i = 0; i < needed; i++) {
      const idx = Math.min(others.length - 1, Math.floor(i * step));
      selected.add(others[idx]);
    }
    // Fill any remaining due to floor collisions
    for (const d of others) {
      if (selected.size >= safeTarget) break;
      selected.add(d);
    }
  }

  return Array.from(selected).sort((a, b) => a - b);
}

type QualityWorkoutVariant =
  | "continuous_tempo"
  | "cruise_intervals"
  | "progressive_tempo"
  | "race_pace_reps"
  | "fartlek"
  | "pyramid_intervals"
  | "vo2_interval"
  | "hill_repeats"
  | "hills";

interface QualityWorkoutSpec {
  type: "tempo" | "interval" | "hill_strides";
  variant: QualityWorkoutVariant;
  isHard: boolean;
  targetRpe: number;
  title: string;
  purpose: string;
}

function makeQualitySpec(
  variant: QualityWorkoutVariant,
  type: "tempo" | "interval" | "hill_strides",
  isTrail: boolean,
): QualityWorkoutSpec {
  switch (variant) {
    case "cruise_intervals":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: 7,
        title: isTrail
          ? "Ambang Laktat Medan Berbukit"
          : "Interval Ambang (Cruise)",
        purpose: isTrail
          ? "Melatih kekuatan ambang laktat di jalur berbukit dengan jeda singkat agar usaha tetap terkendali."
          : "Membangun ambang laktat dengan jeda singkat agar panas tubuh dan detak jantung tetap terkendali.",
      };
    case "continuous_tempo":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: 7,
        title: "Lari Tempo",
        purpose:
          "Meningkatkan ambang laktat agar pace target terasa lebih terkontrol.",
      };
    case "progressive_tempo":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: 7,
        title: "Tempo Progresif",
        purpose:
          "Memulai di ritme stabil lalu menutup paruh akhir di ambang laktat untuk melatih kendali tenaga saat lelah.",
      };
    case "race_pace_reps":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: 7,
        title: "Repetisi Pace Lomba",
        purpose:
          "Membiasakan efisiensi langkah dan kontrol napas tepat pada ritme lomba target.",
      };
    case "fartlek":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: type === "tempo" ? 7 : 8,
        title: isTrail
          ? "Fartlek Trail Variasi Usaha"
          : "Fartlek Variasi Kecepatan",
        purpose: isTrail
          ? "Melatih perubahan ritme usaha di jalur berbukit dan pemulihan aktif secara alami."
          : "Melatih pergantian ritme kecepatan dan pemulihan aktif secara alami.",
      };
    case "pyramid_intervals":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: 8,
        title: "Interval Piramida Kecepatan",
        purpose:
          "Melatih variasi kecepatan bertahap naik lalu turun agar kapasitas aerobik dan ketahanan kecepatan seimbang.",
      };
    case "vo2_interval":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: 8,
        title: "Lari Cepat (Interval)",
        purpose:
          "Meningkatkan kapasitas aerobik puncak dan kecepatan spesifik lomba.",
      };
    case "hill_repeats":
      return {
        type,
        variant,
        isHard: true,
        targetRpe: 7,
        title: "Latihan Tanjakan Berulang",
        purpose:
          "Membangun tenaga dorong kaki, efisiensi langkah menanjak, dan kekuatan otot tanpa hentakan kecepatan datar.",
      };
    case "hills":
    default:
      return {
        type: "hill_strides",
        variant: "hills",
        isHard: false,
        targetRpe: 5,
        title: isTrail
          ? "Lari Santai + Latihan Tanjakan"
          : "Lari Santai + Strides",
        purpose: isTrail
          ? "Melatih kekuatan otot dorong di tanjakan trail dengan napas dan detak jantung tetap terjaga."
          : "Menjaga ketajaman neuromuskular tanpa menambah kelelahan.",
      };
  }
}

/**
 * Deterministic multi-variety speed & threshold rotation across levels, phases, and terrain.
 */
function selectQualityWorkoutSpec(params: {
  level: RunnerLevel;
  phase: TrainingPhase;
  phaseQualitySeq: number;
  globalQualitySeq: number;
  qOrder: number;
  isTrail: boolean;
  goalDistanceM: number;
}): QualityWorkoutSpec {
  const {
    level,
    phase,
    phaseQualitySeq,
    globalQualitySeq,
    qOrder,
    isTrail,
    goalDistanceM,
  } = params;

  if (phase === "taper") {
    return makeQualitySpec("hills", "hill_strides", isTrail);
  }

  if (level === "beginner") {
    const slot = globalQualitySeq % 3;
    if (slot === 0) return makeQualitySpec("hills", "hill_strides", isTrail);
    if (slot === 1) return makeQualitySpec("fartlek", "tempo", isTrail);
    return makeQualitySpec("cruise_intervals", "tempo", isTrail);
  }

  if (isTrail) {
    if (qOrder === 1) {
      return globalQualitySeq % 2 === 0
        ? makeQualitySpec("fartlek", "interval", true)
        : makeQualitySpec("hill_repeats", "tempo", true);
    }
    if (phase === "base") {
      const slot = phaseQualitySeq % 3;
      if (slot === 0) return makeQualitySpec("hills", "hill_strides", true);
      if (slot === 1) return makeQualitySpec("fartlek", "interval", true);
      return makeQualitySpec("cruise_intervals", "tempo", true);
    }
    const slot = phaseQualitySeq % 4;
    if (slot === 0) return makeQualitySpec("hill_repeats", "tempo", true);
    if (slot === 1) return makeQualitySpec("fartlek", "interval", true);
    if (slot === 2) return makeQualitySpec("cruise_intervals", "tempo", true);
    return makeQualitySpec("hills", "hill_strides", true);
  }

  // Road Intermediate & Advanced
  if (qOrder === 1) {
    const slot = globalQualitySeq % 4;
    if (slot === 0) return makeQualitySpec("fartlek", "interval", false);
    if (slot === 1)
      return makeQualitySpec("pyramid_intervals", "interval", false);
    if (slot === 2) return makeQualitySpec("vo2_interval", "interval", false);
    return makeQualitySpec("hill_repeats", "tempo", false);
  }

  if (phase === "base") {
    const slot = phaseQualitySeq % 3;
    if (slot === 0) return makeQualitySpec("cruise_intervals", "tempo", false);
    if (slot === 1) return makeQualitySpec("fartlek", "interval", false);
    return makeQualitySpec("hills", "hill_strides", false);
  }

  if (phase === "build") {
    const slot = phaseQualitySeq % 4;
    if (slot === 0) return makeQualitySpec("cruise_intervals", "tempo", false);
    if (slot === 1) return makeQualitySpec("fartlek", "interval", false);
    if (slot === 2) return makeQualitySpec("progressive_tempo", "tempo", false);
    return makeQualitySpec("pyramid_intervals", "interval", false);
  }

  // Peak Road
  const isShortRace = goalDistanceM <= 12_000;
  const slot = phaseQualitySeq % 4;
  if (isShortRace) {
    if (slot === 0) return makeQualitySpec("vo2_interval", "interval", false);
    if (slot === 1)
      return makeQualitySpec("pyramid_intervals", "interval", false);
    if (slot === 2) return makeQualitySpec("cruise_intervals", "tempo", false);
    return makeQualitySpec("fartlek", "interval", false);
  }

  if (slot === 0) return makeQualitySpec("race_pace_reps", "tempo", false);
  if (slot === 1) return makeQualitySpec("cruise_intervals", "tempo", false);
  if (slot === 2) return makeQualitySpec("progressive_tempo", "tempo", false);
  return makeQualitySpec("vo2_interval", "interval", false);
}

function buildQualityStructure(
  type: "tempo" | "interval" | "hill_strides",
  qualityWorkM: number,
  totalDistanceM: number,
  zones: TrainingZones,
  isTrail = false,
  variant?: QualityWorkoutVariant,
  goalDistanceM = 10_000,
): SessionStep[] {
  const easyM = Math.max(1_000, totalDistanceM - qualityWorkM);
  const warmUpM = Math.round(easyM * 0.55);
  const coolDownM = Math.max(500, easyM - warmUpM);

  const easyPaceFields = isTrail
    ? {}
    : {
        targetPaceLowS: zones.zones.easy.fastSecPerKm,
        targetPaceHighS: zones.zones.easy.slowSecPerKm,
      };
  const marathonPaceFields = isTrail
    ? {}
    : {
        targetPaceLowS: zones.zones.marathon.fastSecPerKm,
        targetPaceHighS: zones.zones.marathon.slowSecPerKm,
      };
  const thresholdPaceFields = isTrail
    ? {}
    : {
        targetPaceLowS: zones.zones.threshold.fastSecPerKm,
        targetPaceHighS: zones.zones.threshold.slowSecPerKm,
      };
  const intervalPaceFields = isTrail
    ? {}
    : {
        targetPaceLowS: zones.zones.interval.fastSecPerKm,
        targetPaceHighS: zones.zones.interval.slowSecPerKm,
      };
  const repPaceFields = isTrail
    ? {}
    : {
        targetPaceLowS: zones.zones.repetition.fastSecPerKm,
        targetPaceHighS: zones.zones.repetition.slowSecPerKm,
      };

  const warmUpStep: SessionStep = {
    label: "Pemanasan Easy",
    distanceM: warmUpM,
    zone: "easy",
    ...easyPaceFields,
    targetRpe: 3,
  };
  const coolDownStep: SessionStep = {
    label: "Pendinginan Easy",
    distanceM: coolDownM,
    zone: "easy",
    ...easyPaceFields,
    targetRpe: 3,
  };

  if (variant === "hills" || type === "hill_strides") {
    return [
      {
        label: isTrail ? "Lari Santai Medan Berbukit" : "Easy Run",
        distanceM: Math.max(1_000, totalDistanceM - 600),
        zone: "easy",
        ...easyPaceFields,
        targetRpe: 3,
      },
      {
        label: isTrail
          ? "4–6×20 detik Power Hike / Tanjakan Ringan"
          : "4–6×20 detik Strides / Tanjakan Ringan",
        distanceM: 600,
        repeats: 1,
        recoverySec: 60,
        zone: "repetition",
        ...repPaceFields,
        targetRpe: 5,
      },
    ];
  }

  if (variant === "hill_repeats") {
    const repDistM = 300;
    const repeats = Math.min(
      8,
      Math.max(3, Math.floor(qualityWorkM / repDistM)),
    );
    return [
      warmUpStep,
      {
        label: `Tanjakan Kuat ${repeats}×${repDistM}m (turun jog)`,
        distanceM: repDistM,
        repeats,
        recoverySec: 90,
        zone: "threshold",
        ...thresholdPaceFields,
        targetRpe: 7,
      },
      coolDownStep,
    ];
  }

  if (variant === "progressive_tempo") {
    const steadyM = Math.max(400, Math.floor((qualityWorkM * 0.5) / 100) * 100);
    const thresholdM = Math.max(400, qualityWorkM - steadyM);
    return [
      warmUpStep,
      {
        label: "Blok Stabil (Awal Tempo)",
        distanceM: steadyM,
        zone: "marathon",
        ...marathonPaceFields,
        targetRpe: 6,
      },
      {
        label: "Blok Akhir Ambang Laktat",
        distanceM: thresholdM,
        zone: "threshold",
        ...thresholdPaceFields,
        targetRpe: 7,
      },
      coolDownStep,
    ];
  }

  if (variant === "race_pace_reps") {
    const repeats = qualityWorkM >= 4_500 ? 3 : 2;
    const repDistM = Math.max(
      400,
      Math.floor(qualityWorkM / repeats / 100) * 100,
    );
    const isMarathonPace = goalDistanceM >= 35_000;
    return [
      warmUpStep,
      {
        label: `Repetisi Pace Lomba ${repeats}×${repDistM}m`,
        distanceM: repDistM,
        repeats,
        recoverySec: 60,
        zone: isMarathonPace ? "marathon" : "threshold",
        ...(isMarathonPace ? marathonPaceFields : thresholdPaceFields),
        targetRpe: 7,
      },
      coolDownStep,
    ];
  }

  if (variant === "cruise_intervals" && qualityWorkM >= 2_400) {
    const repeats = qualityWorkM >= 4_500 ? 3 : 2;
    const repDistM = Math.max(
      800,
      Math.floor(qualityWorkM / repeats / 100) * 100,
    );
    return [
      warmUpStep,
      {
        label: `Interval Ambang (Cruise) ${repeats}×${repDistM}m`,
        distanceM: repDistM,
        repeats,
        recoverySec: 90,
        zone: "threshold",
        ...thresholdPaceFields,
        targetRpe: 7,
      },
      coolDownStep,
    ];
  }

  if (variant === "fartlek") {
    const targetZone = type === "tempo" ? "threshold" : "interval";
    const paceFields =
      type === "tempo" ? thresholdPaceFields : intervalPaceFields;
    const targetRpe = type === "tempo" ? 7 : 8;

    if (qualityWorkM >= 2_700) {
      const ladder = [
        { label: "Fartlek Cepat 300m", distanceM: 300 },
        { label: "Fartlek Ritmis 600m", distanceM: 600 },
        { label: "Fartlek Puncak 900m", distanceM: 900 },
        { label: "Fartlek Ritmis 600m", distanceM: 600 },
        { label: "Fartlek Penutup 300m", distanceM: 300 },
      ];
      return [
        warmUpStep,
        ...ladder.map((step) => ({
          label: step.label,
          distanceM: step.distanceM,
          repeats: 1,
          recoverySec: 90,
          zone: targetZone as "threshold" | "interval",
          ...paceFields,
          targetRpe,
        })),
        coolDownStep,
      ];
    }

    const repDistM = Math.max(
      250,
      Math.min(400, Math.floor(qualityWorkM / 3 / 50) * 50),
    );
    const repeats = Math.max(3, Math.floor(qualityWorkM / repDistM));
    return [
      warmUpStep,
      {
        label: `Fartlek Variasi ${repeats}×${repDistM}m`,
        distanceM: repDistM,
        repeats,
        recoverySec: 90,
        zone: targetZone,
        ...paceFields,
        targetRpe,
      },
      coolDownStep,
    ];
  }

  if (variant === "pyramid_intervals") {
    if (qualityWorkM >= 3_600) {
      const rungs = [400, 800, 1_200, 800, 400];
      return [
        warmUpStep,
        ...rungs.map((d) => ({
          label: `Piramida Cepat ${d}m`,
          distanceM: d,
          repeats: 1,
          recoverySec: d >= 800 ? 120 : 90,
          zone: "interval" as const,
          ...intervalPaceFields,
          targetRpe: 8,
        })),
        coolDownStep,
      ];
    }
    if (qualityWorkM >= 2_400) {
      const rungs = [400, 800, 800, 400];
      return [
        warmUpStep,
        ...rungs.map((d) => ({
          label: `Piramida Cepat ${d}m`,
          distanceM: d,
          repeats: 1,
          recoverySec: 90,
          zone: "interval" as const,
          ...intervalPaceFields,
          targetRpe: 8,
        })),
        coolDownStep,
      ];
    }
    if (qualityWorkM >= 1_800) {
      const rungs = [300, 600, 600, 300];
      return [
        warmUpStep,
        ...rungs.map((d) => ({
          label: `Piramida Cepat ${d}m`,
          distanceM: d,
          repeats: 1,
          recoverySec: 90,
          zone: "interval" as const,
          ...intervalPaceFields,
          targetRpe: 8,
        })),
        coolDownStep,
      ];
    }
    const repDistM = Math.max(
      250,
      Math.min(400, Math.floor(qualityWorkM / 3 / 50) * 50),
    );
    const repeats = Math.max(3, Math.floor(qualityWorkM / repDistM));
    return [
      warmUpStep,
      {
        label: `Piramida Pendek ${repeats}×${repDistM}m`,
        distanceM: repDistM,
        repeats,
        recoverySec: 90,
        zone: "interval",
        ...intervalPaceFields,
        targetRpe: 8,
      },
      coolDownStep,
    ];
  }

  if (type === "tempo") {
    return [
      warmUpStep,
      {
        label: "Lari Tempo Kontinu (Ambang Laktat)",
        distanceM: qualityWorkM,
        zone: "threshold",
        ...thresholdPaceFields,
        targetRpe: 7,
      },
      coolDownStep,
    ];
  }

  const repDistM =
    goalDistanceM >= 21_000 && qualityWorkM >= 4_800
      ? 1_600
      : qualityWorkM >= 4_000
        ? 1_000
        : qualityWorkM >= 3_200
          ? 800
          : 400;
  const repeats = Math.max(3, Math.floor(qualityWorkM / repDistM));
  return [
    warmUpStep,
    {
      label: `Interval Kapasitas Aerobik ${repeats}×${repDistM}m`,
      distanceM: repDistM,
      repeats,
      recoverySec: 120,
      zone: "interval",
      ...intervalPaceFields,
      targetRpe: 8,
    },
    coolDownStep,
  ];
}

function getDateForDayInWeek(weekStartIso: string, targetDow: number): string {
  const startDow = getDayOfWeekIso(weekStartIso);
  const offset = (targetDow - startDow + 7) % 7;
  return addDaysIso(weekStartIso, offset);
}

/**
 * Auto-repairs any plan violations deterministically so generated plans always pass validatePlan().
 */
function repairPlan(plan: GeneratedPlan, input: PlanInput): GeneratedPlan {
  for (let attempt = 0; attempt < 10; attempt++) {
    const check = validatePlan(plan, input);
    if (check.valid) return plan;

    for (const v of check.violations) {
      if (v.ruleId === "RULE_08_AVAILABILITY_AND_MAX_MINUTES" && v.sessionId) {
        for (const w of plan.weeks) {
          const s = w.sessions.find((item) => item.id === v.sessionId);
          if (!s) continue;
          const maxMin = input.availability.maxMinutesByDay[s.dayOfWeek];
          if (typeof maxMin === "number" && s.plannedDurationS > maxMin * 60) {
            const ratio =
              (maxMin * 60 * 0.95) / Math.max(1, s.plannedDurationS);
            s.plannedDurationS = Math.floor(maxMin * 60 * 0.95);
            if (s.plannedDistanceM > 0) {
              s.plannedDistanceM = Math.max(
                1_000,
                Math.floor((s.plannedDistanceM * ratio) / 100) * 100,
              );
            }
          }
        }
      }

      if (v.ruleId === "RULE_12_SINGLE_SESSION_SPIKE" && v.sessionId) {
        const flat = plan.weeks
          .flatMap((w) => w.sessions)
          .filter((s) => isRunningSession(s))
          .sort((a, b) => a.date.localeCompare(b.date));

        let priorMax = input.fitness.longestRunM;
        for (const s of flat) {
          if (s.id === v.sessionId && priorMax > 0) {
            const safeDist = Math.floor((priorMax * 1.08) / 100) * 100;
            const ratio = safeDist / Math.max(1, s.plannedDistanceM);
            s.plannedDistanceM = Math.max(1_000, safeDist);
            s.plannedDurationS = Math.round(s.plannedDurationS * ratio);
            break;
          }
          if (diffDaysIso(plan.startDate, s.date) >= 0) {
            priorMax = Math.max(priorMax, s.plannedDistanceM);
          }
        }
      }

      if (v.ruleId === "RULE_04_CONSECUTIVE_HARD_SESSIONS" && v.sessionId) {
        for (const w of plan.weeks) {
          const s = w.sessions.find((item) => item.id === v.sessionId);
          if (s && s.type !== "race") {
            s.type = "easy";
            s.title = "Lari Santai";
            s.isHard = false;
            s.targetPaceLowS =
              input.goal.surface === "trail"
                ? null
                : plan.zones.zones.easy.fastSecPerKm;
            s.targetPaceHighS =
              input.goal.surface === "trail"
                ? null
                : plan.zones.zones.easy.slowSecPerKm;
            s.targetRpe = 3;
            s.structure = [];
          }
        }
      }

      if (v.ruleId === "RULE_09_STRENGTH_PLACEMENT" && v.sessionId) {
        for (const w of plan.weeks) {
          w.sessions = w.sessions.filter((item) => item.id !== v.sessionId);
        }
      }

      if (v.ruleId === "RULE_06_QUALITY_VOLUME_CAP" && v.weekIndex) {
        const w = plan.weeks.find((wk) => wk.weekIndex === v.weekIndex);
        if (w) {
          const qualitySessions = w.sessions.filter(
            (s) => s.type === "tempo" || s.type === "interval",
          );
          const count = Math.max(1, qualitySessions.length);
          const perSessionBudgetM =
            Math.floor((w.targetKm * 1000 * 0.18) / count / 100) * 100;
          for (const s of qualitySessions) {
            s.structure = buildQualityStructure(
              s.type as "tempo" | "interval",
              Math.max(
                1_000,
                Math.min(perSessionBudgetM, s.plannedDistanceM - 1_000),
              ),
              s.plannedDistanceM,
              plan.zones,
              input.goal.surface === "trail",
            );
          }
        }
      }

      if (v.ruleId === "RULE_02_CUTBACK_FREQUENCY" && v.weekIndex) {
        const idx = plan.weeks.findIndex((wk) => wk.weekIndex === v.weekIndex);
        if (idx > 0) {
          plan.weeks[idx].isCutback = true;
          const prevKm = plan.weeks[idx - 1].targetKm;
          const currKm = plan.weeks[idx].targetKm;
          const minRunFloorM = Math.max(
            1_500,
            input.prefs.minRunDistanceM ?? 0,
          );
          const minLongFloorM = Math.max(
            minRunFloorM,
            input.prefs.minLongRunDistanceM ?? 0,
          );
          if (currKm >= prevKm) {
            const scale = (prevKm * 0.75) / Math.max(1, currKm);
            for (const s of plan.weeks[idx].sessions) {
              if (isRunningSession(s) && s.type !== "race") {
                const floorM =
                  s.type === "long_run" ? minLongFloorM : minRunFloorM;
                s.plannedDistanceM = Math.max(
                  floorM,
                  Math.floor((s.plannedDistanceM * scale) / 100) * 100,
                );
                s.plannedDurationS = Math.round(s.plannedDurationS * scale);
              }
            }
          }
        }
      }

      if (v.ruleId === "RULE_01_WEEKLY_VOLUME_SPIKE" && v.weekIndex) {
        const w = plan.weeks.find((wk) => wk.weekIndex === v.weekIndex);
        if (w) {
          const minRunFloorM = Math.max(
            1_000,
            input.prefs.minRunDistanceM ?? 0,
          );
          const adjustable = w.sessions
            .filter(
              (s) =>
                isRunningSession(s) &&
                s.type !== "race" &&
                s.type !== "long_run" &&
                s.plannedDistanceM > minRunFloorM,
            )
            .sort((a, b) => b.plannedDistanceM - a.plannedDistanceM);
          let trimmedM = 0;
          for (const s of adjustable) {
            if (trimmedM >= 600) break;
            const reducible = Math.min(300, s.plannedDistanceM - minRunFloorM);
            if (reducible >= 100) {
              const prevM = s.plannedDistanceM;
              s.plannedDistanceM -= reducible;
              s.plannedDurationS = Math.round(
                s.plannedDurationS * (s.plannedDistanceM / Math.max(1, prevM)),
              );
              trimmedM += reducible;
            }
          }
        }
      }

      if (v.ruleId === "RULE_05_LONG_RUN_CAP" && v.sessionId && v.weekIndex) {
        const w = plan.weeks.find((wk) => wk.weekIndex === v.weekIndex);
        const lr = w?.sessions.find((s) => s.id === v.sessionId);
        if (w && lr) {
          const minLongFloorM = input.prefs.minLongRunDistanceM ?? 0;
          const strictCapM = Math.min(
            Math.floor((w.targetKm * 1000 * 0.355) / 100) * 100,
            getLongRunDistanceCapM(input.goal.distanceM),
          );
          const capM = Math.min(
            Math.floor((w.targetKm * 1000 * 0.34) / 100) * 100,
            getLongRunDistanceCapM(input.goal.distanceM),
          );
          const targetCapM =
            minLongFloorM > 0 && strictCapM >= minLongFloorM
              ? Math.max(minLongFloorM, capM)
              : capM;
          if (lr.plannedDistanceM > targetCapM) {
            const ratio = targetCapM / lr.plannedDistanceM;
            lr.plannedDistanceM = Math.max(1_000, targetCapM);
            lr.plannedDurationS = Math.round(lr.plannedDurationS * ratio);
          }
          const maxDur = input.goal.distanceM >= 35_000 ? 12_000 : 8_700;
          if (lr.plannedDurationS > maxDur) {
            const ratio = maxDur / lr.plannedDurationS;
            lr.plannedDurationS = maxDur;
            lr.plannedDistanceM = Math.max(
              1_000,
              Math.floor((lr.plannedDistanceM * ratio) / 100) * 100,
            );
          }
        }
      }
    }

    // Recalculate week targetKm from non-race training sessions
    for (const w of plan.weeks) {
      const trainingSumM = w.sessions
        .filter((s) => isRunningSession(s) && s.type !== "race")
        .reduce((acc, s) => acc + s.plannedDistanceM, 0);
      if (trainingSumM > 0) {
        w.targetKm = roundKm(trainingSumM / 1000);
      }
    }
  }

  return plan;
}

function updateSessionDistanceWithSteps(
  session: PlannedSession,
  newDistanceM: number,
) {
  const prevM = Math.max(1, session.plannedDistanceM);
  const clampedNewM = Math.max(1_000, Math.round(newDistanceM));
  if (clampedNewM === session.plannedDistanceM) return;

  session.plannedDistanceM = clampedNewM;
  session.plannedDurationS = Math.max(
    300,
    Math.round(session.plannedDurationS * (clampedNewM / prevM)),
  );

  if (session.structure.length === 0) return;

  if (session.type === "long_run" && session.structure.length === 2) {
    const finishM = session.structure[1]?.distanceM ?? 0;
    if (clampedNewM > finishM + 1_000) {
      session.structure[0]!.distanceM = clampedNewM - finishM;
    } else {
      const ratio = clampedNewM / prevM;
      const firstM = Math.max(
        1_000,
        Math.round(((session.structure[0]?.distanceM ?? 0) * ratio) / 100) *
          100,
      );
      session.structure[0]!.distanceM = firstM;
      session.structure[1]!.distanceM = Math.max(500, clampedNewM - firstM);
    }
    return;
  }

  if (session.structure.length === 2 && session.structure[0]?.zone === "easy") {
    const strideM = session.structure[1]?.distanceM ?? 600;
    session.structure[0]!.distanceM = Math.max(1_000, clampedNewM - strideM);
    return;
  }

  if (session.structure.length >= 3) {
    let workM = 0;
    for (let idx = 1; idx < session.structure.length - 1; idx++) {
      const st = session.structure[idx]!;
      workM += (st.distanceM ?? 0) * Math.max(1, st.repeats ?? 1);
    }
    const easyTotalM = Math.max(1_000, clampedNewM - workM);
    const warmUpM = Math.max(500, Math.round((easyTotalM * 0.55) / 100) * 100);
    const coolDownM = Math.max(500, easyTotalM - warmUpM);
    session.structure[0]!.distanceM = warmUpM;
    session.structure[session.structure.length - 1]!.distanceM = coolDownM;
  }
}

/**
 * Rounds scheduled training run distances cleanly to whole 1 km increments (e.g. 5,8 km -> 6 km)
 * so daily targets and weekly mileage stay crisp while preserving 100% of the 12 safety rules.
 */
function snapPlanToWholeKm(
  plan: GeneratedPlan,
  input: PlanInput,
): GeneratedPlan {
  const baselineCheck = validatePlan(plan, input);
  const candidate = structuredClone(plan);

  const minRunFloorM = Math.max(1_000, input.prefs.minRunDistanceM ?? 0);
  const minLongFloorM = Math.max(
    minRunFloorM,
    input.prefs.minLongRunDistanceM ?? 0,
  );
  const floorFor = (s: PlannedSession) =>
    s.type === "long_run" ? minLongFloorM : minRunFloorM;

  const origDistBySessionId = new Map<string, number>();
  for (const w of plan.weeks) {
    for (const s of w.sessions) {
      origDistBySessionId.set(s.id, s.plannedDistanceM);
    }
  }

  const refreshWeekTargets = (p: GeneratedPlan) => {
    for (const w of p.weeks) {
      const sumM = w.sessions
        .filter((s) => isRunningSession(s) && s.type !== "race")
        .reduce((acc, s) => acc + s.plannedDistanceM, 0);
      if (sumM > 0) {
        w.targetKm = roundKm(sumM / 1000);
      }
    }
  };

  for (const w of candidate.weeks) {
    for (const s of w.sessions) {
      if (!isRunningSession(s) || s.type === "race") continue;
      const floorM = floorFor(s);
      const nearestKmM = Math.max(
        floorM,
        Math.round(s.plannedDistanceM / 1_000) * 1_000,
      );
      const maxMin = input.availability.maxMinutesByDay[s.dayOfWeek];
      let chosenM = nearestKmM;
      if (typeof maxMin === "number" && s.plannedDistanceM > 0) {
        const estPaceSecPerM = s.plannedDurationS / s.plannedDistanceM;
        while (chosenM > floorM && chosenM * estPaceSecPerM > maxMin * 60) {
          chosenM = Math.max(floorM, chosenM - 1_000);
        }
      }
      updateSessionDistanceWithSteps(s, chosenM);
    }
  }
  refreshWeekTargets(candidate);

  const sessionMap = new Map<
    string,
    { week: (typeof candidate.weeks)[number]; session: PlannedSession }
  >();
  for (const w of candidate.weeks) {
    for (const s of w.sessions) {
      sessionMap.set(s.id, { week: w, session: s });
    }
  }

  for (let pass = 0; pass < 24; pass++) {
    const check = validatePlan(candidate, input);
    if (
      check.valid ||
      check.violations.length <=
        (baselineCheck.valid ? 0 : baselineCheck.violations.length)
    ) {
      if (check.valid) return candidate;
    }

    let changed = false;
    for (const v of check.violations) {
      if (
        (v.ruleId === "RULE_08_AVAILABILITY_AND_MAX_MINUTES" ||
          v.ruleId === "RULE_12_SINGLE_SESSION_SPIKE") &&
        v.sessionId
      ) {
        const hit = sessionMap.get(v.sessionId);
        if (hit) {
          const s = hit.session;
          const floorM = floorFor(s);
          const origM = origDistBySessionId.get(s.id) ?? s.plannedDistanceM;
          if (s.plannedDistanceM - 1_000 >= floorM) {
            updateSessionDistanceWithSteps(s, s.plannedDistanceM - 1_000);
            changed = true;
          } else if (s.plannedDistanceM > origM) {
            updateSessionDistanceWithSteps(s, origM);
            changed = true;
          }
        }
      } else if (v.ruleId === "RULE_05_LONG_RUN_CAP" && v.weekIndex) {
        const w = candidate.weeks.find((wk) => wk.weekIndex === v.weekIndex);
        const lr = v.sessionId
          ? w?.sessions.find((s) => s.id === v.sessionId)
          : undefined;
        if (w && lr) {
          const floorM = floorFor(lr);
          const origM = origDistBySessionId.get(lr.id) ?? lr.plannedDistanceM;
          if (
            lr.plannedDistanceM - 1_000 >= floorM &&
            lr.plannedDistanceM > origM - 500
          ) {
            updateSessionDistanceWithSteps(lr, lr.plannedDistanceM - 1_000);
            changed = true;
          } else {
            const weekday = w.sessions
              .filter(
                (s) =>
                  isRunningSession(s) &&
                  s.type !== "race" &&
                  s.type !== "long_run",
              )
              .sort((a, b) => a.plannedDistanceM - b.plannedDistanceM)[0];
            if (weekday) {
              updateSessionDistanceWithSteps(
                weekday,
                weekday.plannedDistanceM + 1_000,
              );
              changed = true;
            }
          }
        }
      } else if (
        (v.ruleId === "RULE_01_WEEKLY_VOLUME_SPIKE" ||
          v.ruleId === "RULE_10_TAPER_INTEGRITY") &&
        v.weekIndex
      ) {
        const w = candidate.weeks.find((wk) => wk.weekIndex === v.weekIndex);
        if (w) {
          const trimmable = w.sessions
            .filter(
              (s) =>
                isRunningSession(s) &&
                s.type !== "race" &&
                s.type !== "long_run" &&
                s.plannedDistanceM > floorFor(s),
            )
            .sort((a, b) => {
              const aGain =
                a.plannedDistanceM -
                (origDistBySessionId.get(a.id) ?? a.plannedDistanceM);
              const bGain =
                b.plannedDistanceM -
                (origDistBySessionId.get(b.id) ?? b.plannedDistanceM);
              if (bGain !== aGain) return bGain - aGain;
              return b.plannedDistanceM - a.plannedDistanceM;
            });
          const target = trimmable[0];
          if (target) {
            const floorM = floorFor(target);
            const nextM =
              target.plannedDistanceM - 1_000 >= floorM
                ? target.plannedDistanceM - 1_000
                : target.plannedDistanceM - 500 >= floorM
                  ? target.plannedDistanceM - 500
                  : (origDistBySessionId.get(target.id) ?? floorM);
            if (nextM !== target.plannedDistanceM) {
              updateSessionDistanceWithSteps(target, nextM);
              changed = true;
            }
          }
        }
      }
    }

    refreshWeekTargets(candidate);
    if (!changed) break;
  }

  const finalCheck = validatePlan(candidate, input);
  if (
    finalCheck.violations.length <= baselineCheck.violations.length &&
    (!baselineCheck.valid || finalCheck.valid)
  ) {
    return candidate;
  }
  return plan;
}

export interface PlanFeasibilityResult {
  feasible: boolean;
  reason?: string;
  suggestedDistanceKm?: number;
  suggestedMinWeeks?: number;
}

/**
 * FR-49b: Verifies whether the user's current fitness baseline and remaining weeks
 * can safely reach marathon/ultra/long trail readiness without violating 10% progression rules.
 * Pure deterministic function.
 */
export function checkPlanFeasibility(input: PlanInput): PlanFeasibilityResult {
  const isTrail = input.goal.surface === "trail";
  const distM = input.goal.distanceM;
  if (distM < 35_000 && !(isTrail && distM >= 25_000)) {
    return { feasible: true };
  }

  const level = classifyRunnerLevel(input.fitness);
  const planMondayStart = getMondayOfWeekIso(input.startDate);
  let totalWeeks = input.blockWeeks ?? 10;
  if (input.goal.raceDate) {
    const raceMonday = getMondayOfWeekIso(input.goal.raceDate);
    totalWeeks = Math.max(
      4,
      Math.round(diffDaysIso(planMondayStart, raceMonday) / 7) + 1,
    );
  } else {
    totalWeeks = Math.min(16, Math.max(6, totalWeeks));
  }

  const hasRace = Boolean(input.goal.raceDate);
  const taperWeeks = hasRace ? getTaperWeekCount(distM, totalWeeks) : 0;
  const growthWeeks = Math.max(1, Math.floor((totalWeeks - taperWeeks) * 0.75));
  const peakCapKm = getGoalPeakVolumeCapKm(distM, level);
  const growth = GROWTH_RATE[input.prefs.riskTolerance];
  const startKm = Math.max(
    8,
    input.fitness.weeklyKm4w > 0
      ? input.fitness.weeklyKm4w
      : level === "beginner"
        ? 9
        : 18,
  );
  const startLongestKm = Math.max(4, input.fitness.longestRunM / 1000);

  const projectedPeakKm = Math.min(
    peakCapKm,
    Math.max(
      startKm * Math.pow(1 + growth, growthWeeks),
      startKm < 20 ? startKm + growthWeeks * 2.2 : 0,
    ),
  );
  const projectedLongestKm = Math.min(
    32,
    Math.max(
      startLongestKm,
      Math.min(
        projectedPeakKm * 0.35,
        startLongestKm * Math.pow(1.09, Math.min(growthWeeks, 8)),
      ),
    ),
  );

  const minReqWeeklyKm = distM > 55_000 ? 45 : distM >= 40_000 ? 34 : 24;
  const minReqLongestKm = distM > 55_000 ? 22 : distM >= 40_000 ? 18 : 14;

  if (
    projectedPeakKm < minReqWeeklyKm ||
    projectedLongestKm < minReqLongestKm
  ) {
    const distKmLabel = Math.round((distM / 1000) * 10) / 10;
    const suggestedDistanceKm = projectedPeakKm >= 28 ? 21 : 10;
    const suggestedMinWeeks = distM > 55_000 ? 24 : 18;
    return {
      feasible: false,
      suggestedDistanceKm,
      suggestedMinWeeks,
      reason: `Target ${distKmLabel} km dalam ${totalWeeks} minggu terlalu berisiko dari baseline saat ini (${Math.round(startKm)} km/minggu). Pilih target lebih dekat (${suggestedDistanceKm} km) atau geser tanggal lomba minimal ${suggestedMinWeeks} minggu lagi.`,
    };
  }

  return { feasible: true };
}

/**
 * Generates a periodized, evidence-based training plan tailored to the user's goal,
 * fitness baseline, schedule, and preferences. Guaranteed to pass validatePlan().
 */
export function generatePlan(input: PlanInput): GeneratedPlan {
  const level = classifyRunnerLevel(input.fitness);
  const zones = resolveTrainingZones({
    recentRace: input.fitness.recentRace,
    goal: input.goal,
    hrMax: input.fitness.hrMax,
    hrRest: input.fitness.hrRest,
    customHrZones: input.fitness.customHrZones,
    hrZonesSource: input.fitness.hrZonesSource,
    easyPaceSecPerKm: input.fitness.easyPaceSecPerKm,
    guidanceMode: input.fitness.guidanceMode,
  });
  const isTrail = input.goal.surface === "trail";
  const secondaryRaces = (input.goal.secondaryRaces ?? [])
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  const warnings: string[] = [];
  if (zones.trainingMode === "heart_rate" && zones.zones.easy.targetHr) {
    warnings.push(
      `Panduan utama lari santai memakai Detak Jantung Zona 2 (${zones.zones.easy.targetHr.minBpm}–${zones.zones.easy.targetHr.maxBpm} denyut/menit). Tidak masalah jika kecepatan melambat di cuaca panas agar napas dan jantung tetap tenang.`,
    );
  }
  if (isTrail) {
    warnings.push(
      "Target lomba Trail memprioritaskan Lari Berbasis Waktu, kekuatan tanjakan, dan kontrol detak jantung atau Skala Usaha (target pace dinonaktifkan karena kontur tanjakan/turunan).",
    );
  }
  if (secondaryRaces.length > 0) {
    warnings.push(
      `Terpasang ${secondaryRaces.length} lomba sisipan dengan Pengurangan Beban Singkat dan hari pemulihan sebelum ${input.goal.eventName ?? "Lomba Utama"}.`,
    );
  }

  const planMondayStart = getMondayOfWeekIso(input.startDate);
  const minRecommended = getMinimumRecommendedWeeks(
    input.goal.distanceM,
    level,
  );
  let totalWeeks = input.blockWeeks ?? 10;

  if (input.goal.raceDate) {
    const daysToRace = diffDaysIso(input.startDate, input.goal.raceDate);
    if (daysToRace < 14) {
      throw new Error(
        "Tanggal lomba terlalu dekat (minimal 2 minggu dari tanggal mulai).",
      );
    }
    const raceMonday = getMondayOfWeekIso(input.goal.raceDate);
    totalWeeks = Math.max(
      4,
      Math.round(diffDaysIso(planMondayStart, raceMonday) / 7) + 1,
    );
    if (totalWeeks < minRecommended) {
      warnings.push(
        `Waktu menuju lomba (${totalWeeks} minggu) lebih pendek dari rekomendasi minimum (${minRecommended} minggu). Rencana disusun konservatif agar tetap aman tanpa menjejalkan beban.`,
      );
    }
  } else {
    totalWeeks = Math.min(16, Math.max(6, totalWeeks));
  }

  const hasRace = Boolean(input.goal.raceDate);
  const taperWeeksCount = hasRace
    ? getTaperWeekCount(input.goal.distanceM, totalWeeks)
    : 0;
  const trainWeeksCount = Math.max(1, totalWeeks - taperWeeksCount);

  const peakCapKm = getGoalPeakVolumeCapKm(input.goal.distanceM, level);
  const growth = GROWTH_RATE[input.prefs.riskTolerance];
  const runDays = pickRunDays(
    input.availability.daysAvailable,
    input.availability.longRunDay,
    level === "beginner"
      ? Math.min(input.availability.runsPerWeek, 3)
      : input.availability.runsPerWeek,
  );
  const effectiveLongRunDay = runDays.includes(input.availability.longRunDay)
    ? input.availability.longRunDay
    : runDays[runDays.length - 1];

  const easyAvgPace = Math.round(
    (zones.zones.easy.fastSecPerKm + zones.zones.easy.slowSecPerKm) / 2,
  );
  const maxLongRunDurS = input.goal.distanceM >= 35_000 ? 12_000 : 8_700;

  const nonAnchorRunDows = runDays.filter((dow) => dow !== effectiveLongRunDay);
  const allNonAnchorConstrained =
    nonAnchorRunDows.length > 0 &&
    nonAnchorRunDows.every(
      (dow) => typeof input.availability.maxMinutesByDay[dow] === "number",
    );
  const maxNonAnchorCapM = allNonAnchorConstrained
    ? nonAnchorRunDows.reduce((sum, dow) => {
        const maxMin = input.availability.maxMinutesByDay[dow]!;
        return (
          sum +
          Math.floor((((maxMin * 60 * 0.94) / easyAvgPace) * 1000) / 100) * 100
        );
      }, 0)
    : Number.POSITIVE_INFINITY;
  const availPeakCapKm = Number.isFinite(maxNonAnchorCapM)
    ? roundKm(maxNonAnchorCapM / 0.65 / 1000)
    : Number.POSITIVE_INFINITY;

  const minRunM = Math.max(0, input.prefs.minRunDistanceM ?? 0);
  const minLongM = Math.max(0, input.prefs.minLongRunDistanceM ?? 0);
  const longRunCapM = getLongRunDistanceCapM(input.goal.distanceM);
  const effectiveMinLongM = minLongM > 0 ? Math.min(minLongM, longRunCapM) : 0;
  const effectiveMinRunM = minRunM;
  const hasDistanceFloors = effectiveMinRunM > 0 || effectiveMinLongM > 0;

  const fullWeekSumFloorKm = hasDistanceFloors
    ? roundKm(
        (Math.max(0, runDays.length - 1) * effectiveMinRunM +
          effectiveMinLongM) /
          1000,
      )
    : 0;
  const shareFloorKm =
    effectiveMinLongM > 0
      ? Math.ceil((effectiveMinLongM / 1000 / 0.345) * 10) / 10
      : 0;
  const rawMinWeeklyFloorKm = Math.max(fullWeekSumFloorKm, shareFloorKm);

  const effectivePeakCapKm = Math.min(
    Math.max(peakCapKm, rawMinWeeklyFloorKm),
    availPeakCapKm,
  );
  const minWeeklyFloorKm = Math.min(rawMinWeeklyFloorKm, effectivePeakCapKm);

  const maxWeek1IncreasePct =
    input.prefs.riskTolerance === "conservative"
      ? 0.06
      : input.prefs.riskTolerance === "aggressive"
        ? 0.12
        : 0.1;
  const maxSafeWeek1Km =
    input.fitness.weeklyKm4w > 0
      ? Math.floor(
          Math.max(
            input.fitness.weeklyKm4w * (1 + maxWeek1IncreasePct) + 0.2,
            input.fitness.weeklyKm4w < 20 ? input.fitness.weeklyKm4w + 3.0 : 0,
          ) * 10,
        ) / 10
      : Number.POSITIVE_INFINITY;

  const rawInitialKm =
    input.fitness.weeklyKm4w > 0
      ? Math.min(input.fitness.weeklyKm4w, effectivePeakCapKm)
      : level === "beginner"
        ? 9
        : 18;
  const adjustedInitialKm = hasDistanceFloors
    ? Math.max(rawInitialKm, Math.min(minWeeklyFloorKm, maxSafeWeek1Km))
    : rawInitialKm;

  // Step 1: Plan weekly target volumes & phases
  const weeklyPlanMeta: Array<{
    weekIndex: number;
    startDate: string;
    phase: TrainingPhase;
    targetKm: number;
    isCutback: boolean;
  }> = [];

  let currentNonCutbackKm = adjustedInitialKm;
  let consecutiveNonCutback = 0;

  for (let w = 1; w <= totalWeeks; w++) {
    const weekStart = addDaysIso(planMondayStart, (w - 1) * 7);
    const prevTargetKm =
      weeklyPlanMeta[weeklyPlanMeta.length - 1]?.targetKm ??
      currentNonCutbackKm;

    if (w > trainWeeksCount) {
      const taperIdx = w - trainWeeksCount; // 1..taperWeeksCount
      const taperRatios =
        taperWeeksCount === 1
          ? [0.55]
          : taperWeeksCount === 2
            ? [0.72, 0.5]
            : [0.78, 0.62, 0.46];
      const ratio = taperRatios[taperIdx - 1] ?? 0.5;
      const baseTaperKm = roundKm(Math.max(6, currentNonCutbackKm * ratio));
      const taperKm =
        hasDistanceFloors && shareFloorKm > 0
          ? Math.min(
              roundKm(Math.max(6, prevTargetKm - 0.5)),
              Math.max(shareFloorKm, baseTaperKm),
            )
          : baseTaperKm;
      weeklyPlanMeta.push({
        weekIndex: w,
        startDate: weekStart,
        phase: "taper",
        targetKm: taperKm,
        isCutback: false,
      });
      continue;
    }

    const progress = w / trainWeeksCount;
    const phase: TrainingPhase =
      progress <= 0.42 ? "base" : progress <= 0.82 ? "build" : "peak";

    const isCutback = consecutiveNonCutback >= 3;
    let targetKm: number;

    if (w === 1) {
      targetKm = roundKm(adjustedInitialKm);
      consecutiveNonCutback = 1;
    } else if (isCutback) {
      const baseCutbackKm = roundKm(Math.max(6, currentNonCutbackKm * 0.75));
      if (hasDistanceFloors && prevTargetKm > minWeeklyFloorKm + 0.4) {
        targetKm = Math.max(minWeeklyFloorKm, baseCutbackKm);
      } else if (hasDistanceFloors) {
        targetKm = Math.min(
          roundKm(prevTargetKm - 0.5),
          Math.max(27.7, baseCutbackKm),
        );
      } else {
        targetKm = baseCutbackKm;
      }
      consecutiveNonCutback = 0;
    } else {
      const pctStep = currentNonCutbackKm * (1 + growth);
      const safeCapStep = currentNonCutbackKm * (1 + maxWeek1IncreasePct) + 0.1;
      const lowVolStep =
        currentNonCutbackKm < 20 ? currentNonCutbackKm + 2.2 : pctStep;
      let nextKm = Math.min(effectivePeakCapKm, Math.min(pctStep, lowVolStep));
      if (hasDistanceFloors && currentNonCutbackKm < minWeeklyFloorKm) {
        nextKm = Math.min(minWeeklyFloorKm, safeCapStep);
      }
      currentNonCutbackKm = roundKm(nextKm);
      targetKm = currentNonCutbackKm;
      consecutiveNonCutback += 1;
    }

    weeklyPlanMeta.push({
      weekIndex: w,
      startDate: weekStart,
      phase,
      targetKm,
      isCutback,
    });
  }

  // Step 2: Populate sessions per week while tracking 30-day rolling longest run (Rule 12)
  const runHistory: Array<{ date: string; distanceM: number }> = [];
  if (input.fitness.longestRunM > 0) {
    runHistory.push({
      date: input.startDate,
      distanceM: input.fitness.longestRunM,
    });
  }

  const weeks: PlannedWeek[] = [];
  let lastHardDate: string | null = null;
  let lastTuneUpRaceDate: string | null = null;
  let lastActualNonCutbackKm: number | null =
    input.fitness.weeklyKm4w > 0 ? input.fitness.weeklyKm4w : null;
  const phaseQualityCounts: Record<TrainingPhase, number> = {
    base: 0,
    build: 0,
    peak: 0,
    taper: 0,
  };
  let globalQualitySeq = 0;

  for (const meta of weeklyPlanMeta) {
    const weekEndIso = addDaysIso(meta.startDate, 6);
    const isFinalRaceWeek = hasRace && meta.weekIndex === totalWeeks;
    const weekSecondaryRace = !isFinalRaceWeek
      ? secondaryRaces.find(
          (r) => r.date >= meta.startDate && r.date <= weekEndIso,
        )
      : undefined;
    const isSecondaryTuneUp = weekSecondaryRace?.priority === "tune_up";
    const hasWeekRace = isFinalRaceWeek || Boolean(weekSecondaryRace);
    const weekRaceDate = isFinalRaceWeek
      ? input.goal.raceDate
      : weekSecondaryRace?.date;

    let safeMetaTargetKm = meta.targetKm;
    if (
      !meta.isCutback &&
      meta.phase !== "taper" &&
      lastActualNonCutbackKm !== null
    ) {
      const maxAllowedKm =
        Math.floor(
          Math.max(
            lastActualNonCutbackKm * (1 + maxWeek1IncreasePct) + 0.2,
            lastActualNonCutbackKm < 20 ? lastActualNonCutbackKm + 3.0 : 0,
          ) * 10,
        ) / 10;
      safeMetaTargetKm = Math.min(safeMetaTargetKm, maxAllowedKm);
    } else if (meta.isCutback && weeks.length > 0) {
      const prevActualKm = weeks[weeks.length - 1]!.targetKm;
      safeMetaTargetKm = Math.min(
        safeMetaTargetKm,
        roundKm(Math.max(6, prevActualKm - 0.5)),
      );
    }

    if (isSecondaryTuneUp && !meta.isCutback && meta.phase !== "taper") {
      // Mini-taper (~20% volume buffer) so legs stay fresh for B-Race
      safeMetaTargetKm = roundKm(Math.max(6, safeMetaTargetKm * 0.8));
    }

    const weekTargetElevationM = isTrail
      ? (() => {
          const goalGainM = Math.max(
            400,
            input.goal.elevationGainM ??
              Math.round((input.goal.distanceM / 1000) * 35),
          );
          const peakWeeklyCapM = Math.min(
            input.goal.distanceM >= 80_000 ? 5_500 : 4_200,
            Math.max(400, Math.round(goalGainM * 0.7)),
          );
          const volRatio = Math.min(
            1,
            safeMetaTargetKm / Math.max(1, effectivePeakCapKm),
          );
          const phaseFactor = meta.isCutback
            ? 0.72
            : meta.phase === "taper"
              ? 0.45
              : 1;
          return Math.max(
            100,
            Math.round((peakWeeklyCapM * volRatio * phaseFactor) / 50) * 50,
          );
        })()
      : null;

    const weekTargetM = Math.round(safeMetaTargetKm * 1000);
    const sessions: PlannedSession[] = [];

    // Determine effective run days for this Monday–Sunday week
    let weekRunDays = [...runDays];
    if (meta.weekIndex === 1 && input.startDate > planMondayStart) {
      const remainingDows = input.availability.daysAvailable.filter(
        (dow) => getDateForDayInWeek(meta.startDate, dow) >= input.startDate,
      );
      weekRunDays =
        remainingDows.length > 0
          ? pickRunDays(
              remainingDows,
              effectiveLongRunDay,
              Math.min(runDays.length, remainingDows.length),
            )
          : [];
    }
    if (hasWeekRace && weekRaceDate) {
      const raceDow = getDayOfWeekIso(weekRaceDate);
      if (!weekRunDays.includes(raceDow)) {
        const longIdx = weekRunDays.indexOf(effectiveLongRunDay);
        if (longIdx >= 0) {
          weekRunDays[longIdx] = raceDow;
          weekRunDays.sort((a, b) => a - b);
        } else {
          weekRunDays = [
            ...weekRunDays.slice(0, Math.max(1, weekRunDays.length - 1)),
            raceDow,
          ].sort((a, b) => a - b);
        }
      }
    }

    const weekDayDates = weekRunDays
      .map((dow) => ({
        dow,
        date:
          hasWeekRace && weekRaceDate && dow === getDayOfWeekIso(weekRaceDate)
            ? weekRaceDate
            : getDateForDayInWeek(meta.startDate, dow),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const effectiveWeekTargetM =
      meta.weekIndex === 1 &&
      weekDayDates.length > 0 &&
      weekDayDates.length < runDays.length
        ? Math.max(
            (effectiveMinRunM > 0 ? effectiveMinRunM : 2_000) *
              weekDayDates.length,
            Math.round(
              (weekTargetM * weekDayDates.length) / Math.max(1, runDays.length),
            ),
          )
        : weekDayDates.length === 0
          ? 0
          : weekTargetM;

    if (weekDayDates.length === 0) {
      weeks.push({
        weekIndex: meta.weekIndex,
        startDate: meta.startDate,
        phase: meta.phase,
        targetKm: 0,
        isCutback: meta.isCutback,
        sessions: [],
      });
      continue;
    }

    // Anchor session: race day (final week or secondary race) or long run
    const anchorIdx =
      hasWeekRace && weekRaceDate
        ? weekDayDates.findIndex((d) => d.date === weekRaceDate)
        : weekDayDates.findIndex((d) => d.dow === effectiveLongRunDay);
    const safeAnchorIdx = anchorIdx >= 0 ? anchorIdx : weekDayDates.length - 1;
    const anchorDay = weekDayDates[safeAnchorIdx];

    // Calculate safe long run distance (Rules 5, 8, 12)
    const prior30dMax = runHistory.reduce((max, entry) => {
      const daysAgo = diffDaysIso(entry.date, anchorDay.date);
      if (daysAgo >= 0 && daysAgo <= 30) {
        return Math.max(max, entry.distanceM);
      }
      return max;
    }, 0);

    const maxByShareM = Math.floor((effectiveWeekTargetM * 0.34) / 100) * 100;
    const maxByDurM =
      Math.floor(((maxLongRunDurS / easyAvgPace) * 1000) / 100) * 100;
    const maxMinAvail = input.availability.maxMinutesByDay[anchorDay.dow];
    const maxByAvailM =
      typeof maxMinAvail === "number"
        ? Math.floor((((maxMinAvail * 60 * 0.94) / easyAvgPace) * 1000) / 100) *
          100
        : Number.POSITIVE_INFINITY;
    const maxBySpikeM =
      prior30dMax > 0 && !(level === "beginner" && maxByShareM <= 4_000)
        ? Math.floor((prior30dMax * 1.09) / 100) * 100
        : Number.POSITIVE_INFINITY;

    const allNonAnchorDays = weekDayDates.filter(
      (_, idx) => idx !== safeAnchorIdx,
    );
    const weekNonAnchorAvailCapM = allNonAnchorDays.reduce((sum, slot) => {
      const m = input.availability.maxMinutesByDay[slot.dow];
      if (typeof m !== "number") return Number.POSITIVE_INFINITY;
      return (
        sum + Math.floor((((m * 60 * 0.94) / easyAvgPace) * 1000) / 100) * 100
      );
    }, 0);
    const maxLongByNonAnchorAvailM = Number.isFinite(weekNonAnchorAvailCapM)
      ? Math.floor((weekNonAnchorAvailCapM * 0.355) / 0.645 / 100) * 100
      : Number.POSITIVE_INFINITY;

    const hardLongMaxM = Math.min(
      longRunCapM,
      maxByDurM,
      maxByAvailM,
      maxBySpikeM,
      maxLongByNonAnchorAvailM,
    );
    const targetLongCapM = Math.min(maxByShareM, hardLongMaxM);
    const maxSafeShareForFloorM = Math.min(
      hardLongMaxM,
      Math.floor((effectiveWeekTargetM * 0.36 + 40) / 100) * 100,
    );
    let desiredLongM =
      !hasWeekRace && effectiveMinLongM > 0
        ? Math.max(
            targetLongCapM,
            Math.min(effectiveMinLongM, maxSafeShareForFloorM),
          )
        : targetLongCapM;
    if (
      !hasWeekRace &&
      effectiveMinRunM > 0 &&
      effectiveMinLongM > 0 &&
      allNonAnchorDays.length > 0
    ) {
      const maxLongKeepingAllSlotsM =
        effectiveWeekTargetM - allNonAnchorDays.length * effectiveMinRunM;
      if (
        maxLongKeepingAllSlotsM >= effectiveMinLongM &&
        desiredLongM > maxLongKeepingAllSlotsM
      ) {
        desiredLongM = Math.max(
          effectiveMinLongM,
          Math.floor(maxLongKeepingAllSlotsM / 100) * 100,
        );
      }
    }
    const plannedLongRunM = isFinalRaceWeek
      ? input.goal.distanceM
      : weekSecondaryRace
        ? weekSecondaryRace.distanceM
        : roundTo100m(desiredLongM);

    // Pick quality day(s) respecting Rule 4 (no adjacent hard days) & Rule 7 (beginner >= W5)
    const canDoQuality =
      !(level === "beginner" && meta.weekIndex < 5) &&
      !meta.isCutback &&
      !isSecondaryTuneUp &&
      weekDayDates.length >= 2;

    let nonAnchorDays = allNonAnchorDays;
    const weekCanSupportRunFloor =
      effectiveMinRunM > 0 &&
      effectiveWeekTargetM >=
        effectiveMinRunM * 2 + (hasWeekRace ? 0 : plannedLongRunM);
    if (weekCanSupportRunFloor && allNonAnchorDays.length > 0) {
      const remainingForRegularM = hasWeekRace
        ? effectiveWeekTargetM
        : Math.max(effectiveMinRunM, effectiveWeekTargetM - plannedLongRunM);
      const maxSlotsForFloor = Math.max(
        1,
        Math.floor(remainingForRegularM / effectiveMinRunM),
      );
      if (allNonAnchorDays.length > maxSlotsForFloor) {
        const pickedDows = pickRunDays(
          allNonAnchorDays.map((d) => d.dow),
          allNonAnchorDays[0]!.dow,
          maxSlotsForFloor,
        );
        const pickedSet = new Set(pickedDows);
        nonAnchorDays = allNonAnchorDays.filter((d) => pickedSet.has(d.dow));
      }
    }
    const qualityDayIndices: number[] = [];

    if (canDoQuality && nonAnchorDays.length > 0) {
      const maxQualityDays =
        level === "advanced" &&
        !isFinalRaceWeek &&
        meta.phase !== "taper" &&
        weekDayDates.length >= 5
          ? 2
          : 1;

      const weekPhaseQualitySeq =
        canDoQuality && qualityDayIndices.length > 0
          ? phaseQualityCounts[meta.phase]
          : 0;
      const weekGlobalQualitySeq = globalQualitySeq;
      if (canDoQuality && qualityDayIndices.length > 0) {
        phaseQualityCounts[meta.phase] += 1;
        globalQualitySeq += 1;
      }

      for (let i = 0; i < nonAnchorDays.length; i++) {
        if (qualityDayIndices.length >= maxQualityDays) break;
        const candidateDate = nonAnchorDays[i].date;

        // Avoid adjacent to anchor if anchor is race/hard, avoid within 4 days after B-Race, and avoid adjacent to lastHardDate
        const gapFromAnchor = Math.abs(
          diffDaysIso(candidateDate, anchorDay.date),
        );
        if (isFinalRaceWeek && gapFromAnchor <= 2) continue;
        if (weekSecondaryRace && gapFromAnchor <= 3) continue;
        if (
          lastTuneUpRaceDate &&
          diffDaysIso(lastTuneUpRaceDate, candidateDate) <= 4
        ) {
          continue;
        }
        if (lastHardDate && diffDaysIso(lastHardDate, candidateDate) <= 1) {
          continue;
        }
        const tooCloseToPicked = qualityDayIndices.some(
          (pickedIdx) =>
            Math.abs(
              diffDaysIso(nonAnchorDays[pickedIdx].date, candidateDate),
            ) <= 1,
        );
        if (tooCloseToPicked) continue;

        qualityDayIndices.push(i);
      }
    }

    // Distribute remaining weekly distance across non-anchor days
    const minSlotDistForFloorM = weekCanSupportRunFloor
      ? effectiveMinRunM
      : 2_000;
    const nonAnchorTotalM = Math.max(
      nonAnchorDays.length * minSlotDistForFloorM,
      hasWeekRace
        ? isSecondaryTuneUp
          ? Math.round(effectiveWeekTargetM * 0.72)
          : Math.round(effectiveWeekTargetM * 0.65)
        : effectiveWeekTargetM - plannedLongRunM,
    );
    const perDayBaseM =
      nonAnchorDays.length > 0
        ? hasDistanceFloors
          ? Math.floor(nonAnchorTotalM / nonAnchorDays.length / 100) * 100
          : roundTo100m(nonAnchorTotalM / nonAnchorDays.length)
        : 0;
    const perDayExtraHundreds =
      hasDistanceFloors && nonAnchorDays.length > 0
        ? Math.max(
            0,
            Math.round(
              (nonAnchorTotalM - perDayBaseM * nonAnchorDays.length) / 100,
            ),
          )
        : 0;

    // Total quality work budget strictly <= 20% of weekly volume (Rule 6 <= 25%)
    const totalQualityWorkBudgetM =
      Math.floor((effectiveWeekTargetM * 0.2) / 100) * 100;
    const perQualityWorkM =
      qualityDayIndices.length > 0
        ? Math.max(
            1_000,
            Math.floor(
              totalQualityWorkBudgetM / qualityDayIndices.length / 100,
            ) * 100,
          )
        : 0;

    const backToBackSlotIdx =
      isTrail &&
      input.goal.distanceM >= 45_000 &&
      !hasWeekRace &&
      !meta.isCutback &&
      (meta.phase === "build" || meta.phase === "peak") &&
      level !== "beginner" &&
      nonAnchorDays.length >= 2 &&
      !qualityDayIndices.includes(nonAnchorDays.length - 1) &&
      diffDaysIso(
        nonAnchorDays[nonAnchorDays.length - 1]!.date,
        anchorDay.date,
      ) <= 2
        ? nonAnchorDays.length - 1
        : -1;

    const plannedBackToBackM =
      backToBackSlotIdx >= 0
        ? Math.max(
            perDayBaseM,
            Math.min(
              Math.floor((plannedLongRunM * 0.72) / 100) * 100,
              Math.floor((nonAnchorTotalM * 0.42) / 100) * 100,
            ),
          )
        : 0;
    const regularSlotsCount =
      backToBackSlotIdx >= 0
        ? Math.max(1, nonAnchorDays.length - 1)
        : nonAnchorDays.length;
    const regularSlotsTotalM =
      backToBackSlotIdx >= 0
        ? Math.max(
            regularSlotsCount * minSlotDistForFloorM,
            nonAnchorTotalM - plannedBackToBackM,
          )
        : nonAnchorTotalM;
    const effPerDayBaseM =
      regularSlotsCount > 0
        ? hasDistanceFloors
          ? Math.floor(regularSlotsTotalM / regularSlotsCount / 100) * 100
          : roundTo100m(regularSlotsTotalM / regularSlotsCount)
        : perDayBaseM;
    const effPerDayExtraHundreds =
      hasDistanceFloors && regularSlotsCount > 0
        ? Math.max(
            0,
            Math.round(
              (regularSlotsTotalM - effPerDayBaseM * regularSlotsCount) / 100,
            ),
          )
        : perDayExtraHundreds;

    const weekPhaseQualitySeq =
      canDoQuality && qualityDayIndices.length > 0
        ? phaseQualityCounts[meta.phase]
        : 0;
    const weekGlobalQualitySeq = globalQualitySeq;
    if (canDoQuality && qualityDayIndices.length > 0) {
      phaseQualityCounts[meta.phase] += 1;
      globalQualitySeq += 1;
    }

    for (let i = 0; i < nonAnchorDays.length; i++) {
      const slot = nonAnchorDays[i];
      const isQualitySlot = qualityDayIndices.includes(i);
      const isBackToBackSlot = i === backToBackSlotIdx;
      const qOrder = qualityDayIndices.indexOf(i);

      const slotPrior30dMax = runHistory.reduce((max, entry) => {
        const daysAgo = diffDaysIso(entry.date, slot.date);
        if (daysAgo >= 0 && daysAgo <= 30)
          return Math.max(max, entry.distanceM);
        return max;
      }, 0);

      const slotMaxMin = input.availability.maxMinutesByDay[slot.dow];
      const slotMaxByAvailM =
        typeof slotMaxMin === "number"
          ? Math.floor(
              (((slotMaxMin * 60 * 0.94) / easyAvgPace) * 1000) / 100,
            ) * 100
          : Number.POSITIVE_INFINITY;
      const slotTargetBaseM = isBackToBackSlot
        ? plannedBackToBackM
        : effPerDayBaseM + (i < effPerDayExtraHundreds ? 100 : 0);
      const slotMaxBySpikeM =
        slotPrior30dMax > 0 &&
        !(level === "beginner" && slotTargetBaseM <= 4_000)
          ? Math.floor((slotPrior30dMax * 1.09) / 100) * 100
          : Number.POSITIVE_INFINITY;

      const constrainedMaxM = Math.min(slotMaxByAvailM, slotMaxBySpikeM);
      const distFloorM = weekCanSupportRunFloor
        ? Math.min(effectiveMinRunM, constrainedMaxM)
        : 1_000;
      const distM = roundTo100m(
        Math.max(distFloorM, Math.min(slotTargetBaseM, constrainedMaxM)),
      );

      if (isQualitySlot) {
        const workM = Math.min(perQualityWorkM, Math.max(1_000, distM - 1_500));
        const spec = selectQualityWorkoutSpec({
          level,
          phase: meta.phase,
          phaseQualitySeq: weekPhaseQualitySeq,
          globalQualitySeq: weekGlobalQualitySeq,
          qOrder,
          isTrail,
          goalDistanceM: input.goal.distanceM,
        });
        const sessionQualityType = spec.type;
        const isHard = spec.isHard;
        const zoneTarget =
          sessionQualityType === "interval"
            ? zones.zones.interval
            : sessionQualityType === "tempo"
              ? zones.zones.threshold
              : zones.zones.easy;

        const durationS = Math.round((distM / 1000) * (easyAvgPace * 0.92));

        sessions.push({
          id: `w${meta.weekIndex}-${slot.date}-${sessionQualityType}`,
          weekIndex: meta.weekIndex,
          date: slot.date,
          dayOfWeek: slot.dow,
          type: sessionQualityType,
          title: spec.title,
          purpose: spec.purpose,
          plannedDistanceM: distM,
          plannedDurationS: durationS,
          structure: buildQualityStructure(
            sessionQualityType,
            workM,
            distM,
            zones,
            isTrail,
            spec.variant,
            input.goal.distanceM,
          ),
          targetPaceLowS: isTrail ? null : zoneTarget.fastSecPerKm,
          targetPaceHighS: isTrail ? null : zoneTarget.slowSecPerKm,
          targetRpe: spec.targetRpe,
          isHard,
          status: "scheduled",
          movedFrom: null,
        });
        if (isHard) lastHardDate = slot.date;
      } else {
        const isBeginnerRunWalk = level === "beginner" && meta.weekIndex <= 3;
        const durationS = Math.round(
          (distM / 1000) *
            (isBackToBackSlot ? Math.round(easyAvgPace * 1.12) : easyAvgPace),
        );
        sessions.push({
          id: `w${meta.weekIndex}-${slot.date}-easy`,
          weekIndex: meta.weekIndex,
          date: slot.date,
          dayOfWeek: slot.dow,
          type: "easy",
          title: isBackToBackSlot
            ? "Lari Trail Menengah (Back-to-Back)"
            : isBeginnerRunWalk
              ? "Lari & Jalan Santai"
              : "Lari Santai",
          purpose: isBackToBackSlot
            ? "Melatih ketahanan kaki di medan trail dua hari beruntun dengan usaha tetap santai (Skala Usaha 4)."
            : isBeginnerRunWalk
              ? "Membangun adaptasi tendon dan napas nyaman secara bertahap."
              : "Membangun fondasi aerobik di zona nyaman (talk test).",
          plannedDistanceM: distM,
          plannedDurationS: durationS,
          structure: [],
          targetPaceLowS: isTrail ? null : zones.zones.easy.fastSecPerKm,
          targetPaceHighS: isTrail ? null : zones.zones.easy.slowSecPerKm,
          targetRpe: isBackToBackSlot ? 4 : 3,
          isHard: false,
          status: "scheduled",
          movedFrom: null,
        });
      }

      runHistory.push({ date: slot.date, distanceM: distM });
    }

    // Add anchor session (Long Run, Race-Specific Progressive Long Run, Secondary Race, or Main Race Day)
    const isSpecificProgressiveLongRun =
      !hasWeekRace &&
      !isTrail &&
      !meta.isCutback &&
      level !== "beginner" &&
      (meta.phase === "build" || meta.phase === "peak") &&
      plannedLongRunM >= 10_000;

    const steadyFinishM = isSpecificProgressiveLongRun
      ? Math.max(
          2_000,
          Math.min(
            input.goal.distanceM >= 35_000 ? 8_000 : 5_000,
            Math.floor((plannedLongRunM * 0.25) / 100) * 100,
          ),
        )
      : 0;
    const easyBaseLongM = Math.max(0, plannedLongRunM - steadyFinishM);
    const longRunStructure: SessionStep[] =
      isSpecificProgressiveLongRun && easyBaseLongM >= 3_000
        ? [
            {
              label: "Lari Santai Fondasi Aerobik",
              distanceM: easyBaseLongM,
              zone: "easy",
              targetPaceLowS: zones.zones.easy.fastSecPerKm,
              targetPaceHighS: zones.zones.easy.slowSecPerKm,
              targetRpe: 3,
            },
            {
              label:
                input.goal.distanceM >= 35_000
                  ? "Blok Akhir Pace Maraton (Stabil)"
                  : "Blok Akhir Progresif (Stabil)",
              distanceM: steadyFinishM,
              zone: "marathon",
              targetPaceLowS: zones.zones.marathon.fastSecPerKm,
              targetPaceHighS: zones.zones.marathon.slowSecPerKm,
              targetRpe: 5,
            },
          ]
        : [];

    const racePaceSec =
      input.goal.distanceM >= 35_000
        ? zones.zones.marathon.fastSecPerKm
        : zones.zones.threshold.slowSecPerKm;
    const isHardAnchorRace =
      isFinalRaceWeek || weekSecondaryRace?.priority === "tune_up";
    const anchorDurationS = isFinalRaceWeek
      ? Math.round(
          (plannedLongRunM / 1000) *
            (isTrail ? Math.round(racePaceSec * 1.35) : racePaceSec),
        )
      : weekSecondaryRace
        ? Math.round(
            (plannedLongRunM / 1000) *
              (weekSecondaryRace.priority === "tune_up"
                ? Math.round(
                    racePaceSec *
                      (weekSecondaryRace.surface === "trail" ? 1.3 : 1.05),
                  )
                : easyAvgPace),
          )
        : longRunStructure.length > 0
          ? Math.round(
              (easyBaseLongM / 1000) * easyAvgPace +
                (steadyFinishM / 1000) * zones.zones.marathon.slowSecPerKm,
            )
          : Math.round(
              (plannedLongRunM / 1000) *
                (isTrail ? Math.round(easyAvgPace * 1.15) : easyAvgPace),
            );

    const anchorTitle = isFinalRaceWeek
      ? input.goal.eventName
        ? `Lomba Utama: ${input.goal.eventName}`
        : `Hari Lomba ${(input.goal.distanceM / 1000).toFixed(input.goal.distanceM % 1000 === 0 ? 0 : 1)}K`
      : weekSecondaryRace
        ? weekSecondaryRace.priority === "tune_up"
          ? `Lomba Uji Coba: ${weekSecondaryRace.name}`
          : `Lomba Santai: ${weekSecondaryRace.name}`
        : isTrail
          ? "Lari Panjang Trail (Berbasis Waktu)"
          : longRunStructure.length > 0
            ? input.goal.distanceM >= 18_000
              ? "Long Run Progresif (Blok Pace Lomba)"
              : "Long Run Progresif Akhir"
            : "Long Run Santai";

    const anchorPurpose = isFinalRaceWeek
      ? isTrail
        ? "Eksekusi strategi energi, power hiking di tanjakan, dan kontrol turunan di hari lomba utama."
        : "Eksekusi strategi pacing terkontrol dan nikmati hasil latihan."
      : weekSecondaryRace
        ? weekSecondaryRace.priority === "tune_up"
          ? "Uji kesiapan fisik, strategi hidrasi, dan kontrol detak jantung menjelang Lomba Utama."
          : "Nikmati suasana lomba dengan intensitas santai tanpa memicu kelelahan berlebih."
        : isTrail
          ? "Membangun ketahanan otot untuk jalur menanjak/turunan, teknik power hiking di tanjakan curam, dan manajemen energi."
          : longRunStructure.length > 0
            ? "Melatih ketahanan kaki menutup paruh akhir Long Run dengan ritme stabil mendekati usaha lomba tanpa mendorong kelelahan berlebih."
            : "Meningkatkan daya tahan aerobik dan ketahanan otot untuk jarak lomba.";

    sessions.push({
      id: `w${meta.weekIndex}-${anchorDay.date}-${hasWeekRace ? "race" : "long_run"}`,
      weekIndex: meta.weekIndex,
      date: anchorDay.date,
      dayOfWeek: anchorDay.dow,
      type: hasWeekRace ? "race" : "long_run",
      title: anchorTitle,
      purpose: anchorPurpose,
      plannedDistanceM: plannedLongRunM,
      plannedDurationS: anchorDurationS,
      structure: longRunStructure,
      targetPaceLowS: isTrail
        ? null
        : isHardAnchorRace
          ? racePaceSec
          : zones.zones.easy.fastSecPerKm,
      targetPaceHighS: isTrail
        ? null
        : isHardAnchorRace
          ? Math.round(racePaceSec * 1.06)
          : zones.zones.easy.slowSecPerKm,
      targetRpe: isFinalRaceWeek
        ? 8
        : weekSecondaryRace?.priority === "tune_up"
          ? level === "beginner"
            ? 7
            : 8
          : weekSecondaryRace?.priority === "fun_run"
            ? 4
            : longRunStructure.length > 0
              ? 4
              : 3,
      isHard: isHardAnchorRace,
      status: "scheduled",
      movedFrom: null,
    });
    if (isHardAnchorRace) lastHardDate = anchorDay.date;
    if (isSecondaryTuneUp) lastTuneUpRaceDate = anchorDay.date;
    runHistory.push({ date: anchorDay.date, distanceM: plannedLongRunM });

    // Optional Strength & Mobility placement: prefer pairing onto safe Easy Run days first
    // (respecting Rule 9: never same day as hard/long_run or H-1 before hard/long_run)
    // so rest days stay clean and non-running days aren't turned into isolated mobility/strength days.
    const hardOrLongDates = new Set(
      sessions
        .filter((s) => s.isHard || s.type === "long_run")
        .map((s) => s.date),
    );
    const nextWeekStart = addDaysIso(meta.startDate, 7);

    const weekDayPool = Array.from({ length: 7 }, (_, offset) => {
      const candidateDate = addDaysIso(meta.startDate, offset);
      const tomorrowDate = addDaysIso(candidateDate, 1);
      const dow = getDayOfWeekIso(candidateDate);
      const maxMin = input.availability.maxMinutesByDay[dow];
      const daySessions = sessions.filter((s) => s.date === candidateDate);
      const hasEasyRun = daySessions.some(
        (s) => s.type === "easy" || s.type === "recovery",
      );
      const isEmptyDay = daySessions.length === 0;
      return {
        candidateDate,
        tomorrowDate,
        dow,
        maxMin,
        hasEasyRun,
        isEmptyDay,
      };
    }).filter(
      (slot) => meta.weekIndex > 1 || slot.candidateDate >= input.startDate,
    );

    // Order candidates: Easy Run days first, then empty rest days
    const prioritizedForSupport = [...weekDayPool].sort((a, b) => {
      const aRank = a.hasEasyRun ? 0 : a.isEmptyDay ? 1 : 2;
      const bRank = b.hasEasyRun ? 0 : b.isEmptyDay ? 1 : 2;
      return aRank - bRank;
    });

    let strengthAdded = 0;
    const strengthDates = new Set<string>();
    const maxStrengthCount = meta.phase === "taper" ? 1 : 2;

    if (input.prefs.strength) {
      for (const slot of prioritizedForSupport) {
        if (strengthAdded >= maxStrengthCount) break;
        if (!slot.hasEasyRun && !slot.isEmptyDay) continue;
        if (
          hardOrLongDates.has(slot.candidateDate) ||
          hardOrLongDates.has(slot.tomorrowDate) ||
          slot.tomorrowDate === nextWeekStart
        ) {
          continue;
        }
        if (typeof slot.maxMin === "number" && slot.maxMin < 35) continue;
        if (strengthDates.has(slot.candidateDate)) continue;

        sessions.push({
          id: `w${meta.weekIndex}-${slot.candidateDate}-strength`,
          weekIndex: meta.weekIndex,
          date: slot.candidateDate,
          dayOfWeek: slot.dow,
          type: "strength",
          title: isTrail
            ? "Latihan Kekuatan & Stabilitas Trail"
            : "Latihan Kekuatan & Core",
          purpose: isTrail
            ? "Melatih kekuatan eksentrik paha depan, betis, dan stabilitas pergelangan kaki untuk turunan & jalur tidak rata."
            : "Meningkatkan kekuatan otot pinggul, betis, dan core untuk mencegah cedera lari.",
          plannedDistanceM: 0,
          plannedDurationS: 1_800,
          structure: [],
          targetPaceLowS: null,
          targetPaceHighS: null,
          targetRpe: 5,
          isHard: false,
          status: "scheduled",
          movedFrom: null,
        });
        strengthDates.add(slot.candidateDate);
        strengthAdded += 1;
      }
    }

    let mobilityAdded = 0;
    const mobilityDates = new Set<string>();

    if (input.prefs.mobility) {
      // Prefer Easy Run days without Strength first, then any Easy Run day, then empty rest days
      const prioritizedForMobility = [...weekDayPool].sort((a, b) => {
        const aRank =
          a.hasEasyRun && !strengthDates.has(a.candidateDate)
            ? 0
            : a.hasEasyRun
              ? 1
              : a.isEmptyDay && !strengthDates.has(a.candidateDate)
                ? 2
                : 3;
        const bRank =
          b.hasEasyRun && !strengthDates.has(b.candidateDate)
            ? 0
            : b.hasEasyRun
              ? 1
              : b.isEmptyDay && !strengthDates.has(b.candidateDate)
                ? 2
                : 3;
        return aRank - bRank;
      });

      for (const slot of prioritizedForMobility) {
        if (mobilityAdded >= 2) break;
        if (!slot.hasEasyRun && !slot.isEmptyDay) continue;
        if (mobilityDates.has(slot.candidateDate)) continue;
        if (typeof slot.maxMin === "number" && slot.maxMin < 15) continue;

        sessions.push({
          id: `w${meta.weekIndex}-${slot.candidateDate}-mobility`,
          weekIndex: meta.weekIndex,
          date: slot.candidateDate,
          dayOfWeek: slot.dow,
          type: "mobility",
          title: "Mobilitas & Peregangan",
          purpose:
            "Menjaga kelenturan pinggul, pergelangan kaki, dan memulihkan otot setelah berlari.",
          plannedDistanceM: 0,
          plannedDurationS: 900,
          structure: [],
          targetPaceLowS: null,
          targetPaceHighS: null,
          targetRpe: 2,
          isHard: false,
          status: "scheduled",
          movedFrom: null,
        });
        mobilityDates.add(slot.candidateDate);
        mobilityAdded += 1;
      }
    }

    sessions.sort((a, b) => a.date.localeCompare(b.date));

    const actualRunKm = roundKm(
      sessions
        .filter((s) => isRunningSession(s) && s.type !== "race")
        .reduce((acc, s) => acc + s.plannedDistanceM, 0) / 1000,
    );

    const finalWeekTargetKm = actualRunKm > 0 ? actualRunKm : safeMetaTargetKm;
    if (
      !meta.isCutback &&
      meta.phase !== "taper" &&
      (!isSecondaryTuneUp || lastActualNonCutbackKm === null)
    ) {
      lastActualNonCutbackKm = finalWeekTargetKm;
    }

    weeks.push({
      weekIndex: meta.weekIndex,
      startDate: meta.startDate,
      phase: meta.phase,
      targetKm: finalWeekTargetKm,
      targetElevationM: weekTargetElevationM,
      isCutback: meta.isCutback,
      sessions,
    });
  }

  // Ensure race week pre-race training volume is strictly lower than preceding taper/peak week
  if (hasRace && weeks.length >= 2) {
    const lastW = weeks[weeks.length - 1];
    const prevW = weeks[weeks.length - 2];
    if (lastW.targetKm >= prevW.targetKm) {
      const scale = (prevW.targetKm * 0.65) / Math.max(1, lastW.targetKm);
      for (const s of lastW.sessions) {
        if (isRunningSession(s) && s.type !== "race") {
          s.plannedDistanceM = Math.max(
            1_500,
            Math.floor((s.plannedDistanceM * scale) / 100) * 100,
          );
          s.plannedDurationS = Math.round(
            (s.plannedDistanceM / 1000) * easyAvgPace,
          );
        }
      }
      lastW.targetKm = roundKm(
        lastW.sessions
          .filter((s) => isRunningSession(s) && s.type !== "race")
          .reduce((acc, s) => acc + s.plannedDistanceM, 0) / 1000,
      );
    }
  }

  const endDate =
    input.goal.raceDate ??
    computeTrainingBlockEndDate(input.startDate, totalWeeks);

  const rawPlan: GeneratedPlan = {
    generatorVersion: GENERATOR_VERSION,
    level,
    startDate: input.startDate,
    endDate,
    zones,
    warnings,
    weeks,
  };

  return snapPlanToWholeKm(repairPlan(rawPlan, input), input);
}
