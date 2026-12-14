import { z } from "zod";
import { diffDaysIso } from "@/lib/training/date";
import type {
  GeneratedPlan,
  PlanInput,
  RiskTolerance,
  SecondaryRaceInput,
  TrainingPhase,
} from "@/types/training";

export const GOAL_DISTANCE_PRESET_METERS = {
  "5k": 5_000,
  "10k": 10_000,
  "21k": 21_097,
  "42k": 42_195,
} as const;

export const BENCHMARK_DISTANCE_METERS = {
  "3k": 3_000,
  "5k": 5_000,
  "10k": 10_000,
  "21k": 21_097,
} as const;

export const secondaryRaceSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(2).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  distanceM: z.number().int().min(1000).max(200_000),
  priority: z.enum(["tune_up", "fun_run"]),
  surface: z.enum(["road", "trail"]),
  elevationGainM: z.number().int().min(0).max(20_000).optional(),
  maxAltitudeM: z.number().int().min(0).max(9_000).optional(),
});

export const onboardingGoalSchema = z
  .object({
    distancePreset: z.enum(["5k", "10k", "21k", "42k", "custom"]),
    customDistanceKm: z.number().min(1).max(170),
    surface: z.enum(["road", "trail"]).optional(),
    eventId: z.string().max(80).optional(),
    eventName: z.string().max(120).optional(),
    elevationGainM: z.number().int().min(0).max(20_000).optional(),
    maxAltitudeM: z.number().int().min(0).max(9_000).optional(),
    hasRaceDate: z.boolean(),
    raceDate: z.string().optional(),
    blockWeeks: z.union([
      z.literal(8),
      z.literal(10),
      z.literal(12),
      z.literal(16),
    ]),
    hasTargetTime: z.boolean(),
    targetTimeS: z.number().int().min(180).max(43_200).optional(),
    secondaryRaces: z.array(secondaryRaceSchema).max(3).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.hasRaceDate &&
      (!data.raceDate || !/^\d{4}-\d{2}-\d{2}$/.test(data.raceDate))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["raceDate"],
        message: "Pilih tanggal lomba yang valid (YYYY-MM-DD).",
      });
    }
    if (data.hasTargetTime && typeof data.targetTimeS !== "number") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetTimeS"],
        message: "Isi target waktu finis jika opsi target waktu diaktifkan.",
      });
    }
  });

export const customHrZonesInputSchema = z.object({
  easy: z.object({
    zoneNumber: z.literal(2),
    minBpm: z.number().int().min(70).max(210),
    maxBpm: z.number().int().min(75).max(220),
  }),
  marathon: z.object({
    zoneNumber: z.literal(3),
    minBpm: z.number().int().min(75).max(215),
    maxBpm: z.number().int().min(80).max(225),
  }),
  threshold: z.object({
    zoneNumber: z.literal(4),
    minBpm: z.number().int().min(80).max(220),
    maxBpm: z.number().int().min(85).max(225),
  }),
  interval: z.object({
    zoneNumber: z.literal(5),
    minBpm: z.number().int().min(85).max(225),
    maxBpm: z.number().int().min(90).max(230),
  }),
});

export const onboardingFitnessSchema = z
  .object({
    fitnessPreset: z.enum(["beginner", "intermediate", "advanced"]),
    weeklyKm4w: z.number().min(0).max(160),
    longestRunKm: z.number().min(0).max(50),
    hasRecentRace: z.boolean(),
    recentRacePreset: z.enum(["3k", "5k", "10k", "21k"]),
    recentRaceTimeS: z.number().int().min(180).max(28_800).optional(),
    trainingGuidanceMode: z.enum(["heart_rate", "pace"]).optional(),
    hrMax: z.number().int().min(130).max(225).optional(),
    hrRest: z.number().int().min(35).max(110).optional(),
    customHrZones: customHrZonesInputSchema.optional(),
    hrZonesSource: z
      .enum(["smartwatch_intervals", "custom", "estimated"])
      .optional(),
    easyPaceSecPerKm: z.number().int().min(210).max(900).optional(),
    runningExperienceMonths: z.number().int().min(0).max(600).optional(),
    previousLongestRunM: z.number().int().min(0).max(200_000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.hasRecentRace && typeof data.recentRaceTimeS !== "number") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recentRaceTimeS"],
        message: "Masukkan waktu tempuh lomba atau tes terakhir.",
      });
    }
  });

export const onboardingScheduleSchema = z
  .object({
    daysAvailable: z
      .array(z.number().int().min(0).max(6))
      .min(2, "Pilih minimal 2 hari tersedia agar ada ruang pemulihan.")
      .max(6, "Sisakan minimal 1 hari istirahat setiap minggu."),
    longRunDay: z.number().int().min(0).max(6),
    weekdayMaxMinutes: z.number().int().min(30).max(180),
  })
  .superRefine((data, ctx) => {
    const uniqueDays = new Set(data.daysAvailable);
    if (uniqueDays.size !== data.daysAvailable.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["daysAvailable"],
        message: "Daftar hari tersedia tidak boleh duplikat.",
      });
    }
    if (!uniqueDays.has(data.longRunDay)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["longRunDay"],
        message: "Hari Long Run harus termasuk di dalam hari yang kamu pilih.",
      });
    }
  });

export const parqSchema = z.object({
  chestPain: z.boolean(),
  dizziness: z.boolean(),
  jointPain: z.boolean(),
  medicalCondition: z.boolean(),
});

export const onboardingPrefsParqSchema = z.object({
  runsPerWeek: z.number().int().min(2).max(6),
  includeStrength: z.boolean(),
  includeMobility: z.boolean(),
  riskTolerance: z.enum(["conservative", "normal", "aggressive"]),
  parqAnswers: parqSchema,
  disclaimerAccepted: z.literal(true, {
    error: "Centang persetujuan non-medis untuk melanjutkan.",
  }),
});

export const onboardingPayloadSchema = onboardingGoalSchema
  .and(onboardingFitnessSchema)
  .and(onboardingScheduleSchema)
  .and(onboardingPrefsParqSchema)
  .superRefine((data, ctx) => {
    if (data.runsPerWeek > data.daysAvailable.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["runsPerWeek"],
        message:
          "Jumlah hari lari per minggu tidak boleh melebihi hari tersedia.",
      });
    }
  });

export type OnboardingPayload = z.infer<typeof onboardingPayloadSchema>;
export type ParqAnswers = z.infer<typeof parqSchema>;

export function isParqFlagged(answers: ParqAnswers): boolean {
  return (
    answers.chestPain ||
    answers.dizziness ||
    answers.jointPain ||
    answers.medicalCondition
  );
}

export function resolveGoalDistanceM(payload: {
  distancePreset: OnboardingPayload["distancePreset"];
  customDistanceKm: number;
}): number {
  if (payload.distancePreset === "custom") {
    return Math.round(payload.customDistanceKm * 1000);
  }
  return GOAL_DISTANCE_PRESET_METERS[payload.distancePreset];
}

/**
 * Pure safety validation for secondary (B/C) races under FR-48b:
 * - Cannot be in the past
 * - Distance must be strictly shorter than the main A-Race
 * - Must leave >= 14 days before A-Race (or >= 21 days if distance >= 21 km)
 * - At least 4 days spacing between any two secondary races
 */
export function validateSecondaryRaceSchedule(options: {
  candidate: SecondaryRaceInput;
  mainDistanceM: number;
  mainRaceDate?: string;
  blockMaxDateIso?: string;
  todayIso: string;
  otherRaces?: SecondaryRaceInput[];
}): string | null {
  const {
    candidate,
    mainDistanceM,
    mainRaceDate,
    blockMaxDateIso,
    todayIso,
    otherRaces = [],
  } = options;

  if (diffDaysIso(todayIso, candidate.date) < 0) {
    return `Lomba sisipan "${candidate.name}" tidak boleh di masa lalu.`;
  }
  if (candidate.distanceM >= mainDistanceM) {
    return `Jarak lomba sisipan "${candidate.name}" (${Math.round((candidate.distanceM / 1000) * 10) / 10} km) harus lebih pendek dari Lomba Utama.`;
  }
  if (mainRaceDate) {
    const minGapDays = candidate.distanceM >= 21_000 ? 21 : 14;
    const daysBeforeMain = diffDaysIso(candidate.date, mainRaceDate);
    if (daysBeforeMain < minGapDays) {
      return `Lomba sisipan "${candidate.name}" harus minimal ${minGapDays} hari sebelum Lomba Utama agar pemulihan cukup.`;
    }
  } else if (blockMaxDateIso && candidate.date > blockMaxDateIso) {
    return `Lomba sisipan "${candidate.name}" harus berada di dalam rentang blok latihan.`;
  }

  for (const other of otherRaces) {
    if (other.id === candidate.id) continue;
    if (Math.abs(diffDaysIso(candidate.date, other.date)) < 7) {
      return `Jarak antara "${candidate.name}" dan "${other.name}" minimal 7 hari agar pemulihan sebelum dan sesudah lomba tidak tumpang tindih.`;
    }
  }

  return null;
}

/**
 * Pure date validation against an explicit reference ISO date (YYYY-MM-DD).
 * Keeps /lib/training free of Date.now() or new Date() side effects.
 */
export function validateOnboardingDates(
  payload: OnboardingPayload,
  todayIso: string,
): string | null {
  if (payload.hasRaceDate && payload.raceDate) {
    const deltaDays = diffDaysIso(todayIso, payload.raceDate);
    if (deltaDays < 14) {
      return "Tanggal lomba minimal 14 hari dari hari ini agar progres latihan tetap aman.";
    }
    if (deltaDays > 540) {
      return "Tanggal lomba maksimal 18 bulan ke depan. Untuk persiapan awal, gunakan blok latihan dulu.";
    }
  }

  const secondary = payload.secondaryRaces ?? [];
  if (secondary.length > 3) {
    return "Maksimal 3 lomba sisipan dalam satu rencana agar pemulihan tetap aman.";
  }

  const mainDistanceM = resolveGoalDistanceM(payload);
  const blockMaxDateIso = payload.hasRaceDate
    ? undefined
    : (() => {
        const d = new Date(`${todayIso}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + payload.blockWeeks * 7 - 1);
        return d.toISOString().slice(0, 10);
      })();

  for (let i = 0; i < secondary.length; i += 1) {
    const err = validateSecondaryRaceSchedule({
      candidate: secondary[i],
      mainDistanceM,
      mainRaceDate:
        payload.hasRaceDate && payload.raceDate ? payload.raceDate : undefined,
      blockMaxDateIso,
      todayIso,
      otherRaces: secondary.slice(0, i),
    });
    if (err) return err;
  }

  return null;
}

/**
 * Converts validated onboarding answers into a pure PlanInput contract.
 * Anchors startDate directly to todayIso so week 1 begins today with zero past dates.
 */
export function toPlanInput(
  payload: OnboardingPayload,
  todayIso: string,
): PlanInput {
  const goalDistanceM = resolveGoalDistanceM(payload);
  const raceDate =
    payload.hasRaceDate && payload.raceDate ? payload.raceDate : undefined;
  const startDate = todayIso;

  const maxMinutesByDay: Partial<Record<number, number>> = {};
  for (const dow of payload.daysAvailable) {
    if (dow !== payload.longRunDay) {
      maxMinutesByDay[dow] = payload.weekdayMaxMinutes;
    }
  }

  const flagged = isParqFlagged(payload.parqAnswers);
  const effectiveRisk: RiskTolerance = flagged
    ? "conservative"
    : payload.riskTolerance;

  return {
    goal: {
      distanceM: goalDistanceM,
      raceDate,
      targetTimeS:
        payload.hasTargetTime && payload.targetTimeS
          ? payload.targetTimeS
          : undefined,
      surface: payload.surface ?? "road",
      eventName: payload.eventName?.trim() || undefined,
      elevationGainM:
        payload.surface === "trail" ? payload.elevationGainM : undefined,
      maxAltitudeM:
        typeof payload.maxAltitudeM === "number"
          ? payload.maxAltitudeM
          : undefined,
      secondaryRaces:
        payload.secondaryRaces && payload.secondaryRaces.length > 0
          ? payload.secondaryRaces
          : undefined,
    },
    fitness: {
      weeklyKm4w: payload.weeklyKm4w,
      longestRunM: Math.round(payload.longestRunKm * 1000),
      recentRace:
        payload.hasRecentRace && payload.recentRaceTimeS
          ? {
              distanceM: BENCHMARK_DISTANCE_METERS[payload.recentRacePreset],
              timeS: payload.recentRaceTimeS,
            }
          : undefined,
      hrMax: payload.hrMax,
      hrRest: payload.hrRest,
      customHrZones: payload.customHrZones,
      hrZonesSource: payload.hrZonesSource,
      easyPaceSecPerKm: payload.easyPaceSecPerKm,
      guidanceMode: payload.trainingGuidanceMode ?? "heart_rate",
      runningExperienceMonths: payload.runningExperienceMonths,
      previousLongestRunM: payload.previousLongestRunM,
    },
    availability: {
      daysAvailable: [...payload.daysAvailable].sort((a, b) => a - b),
      longRunDay: payload.longRunDay,
      maxMinutesByDay,
      runsPerWeek: Math.min(payload.runsPerWeek, payload.daysAvailable.length),
    },
    prefs: {
      riskTolerance: effectiveRisk,
      strength: payload.includeStrength,
      mobility: payload.includeMobility,
    },
    startDate,
    blockWeeks: raceDate ? undefined : payload.blockWeeks,
  };
}

export interface OnboardingPlanSummary {
  totalWeeks: number;
  startDate: string;
  endDate: string;
  goalDistanceM: number;
  surface: "road" | "trail";
  eventName?: string;
  elevationGainM?: number;
  maxAltitudeM?: number;
  secondaryRacesCount: number;
  runsPerWeek: number;
  peakWeekKm: number;
  level: GeneratedPlan["level"];
  zones: GeneratedPlan["zones"];
  phaseCounts: Record<TrainingPhase, number>;
  warnings: string[];
  parqFlagged: boolean;
}

export function summarizePlanPreview(
  plan: GeneratedPlan,
  input: PlanInput,
  parqFlagged: boolean,
): OnboardingPlanSummary {
  const phaseCounts: Record<TrainingPhase, number> = {
    base: 0,
    build: 0,
    peak: 0,
    taper: 0,
  };
  let peakWeekKm = 0;

  for (const week of plan.weeks) {
    phaseCounts[week.phase] += 1;
    if (week.targetKm > peakWeekKm) {
      peakWeekKm = week.targetKm;
    }
  }

  return {
    totalWeeks: plan.weeks.length,
    startDate: plan.startDate,
    endDate: plan.endDate,
    goalDistanceM: input.goal.distanceM,
    surface: input.goal.surface ?? "road",
    eventName: input.goal.eventName,
    elevationGainM: input.goal.elevationGainM,
    maxAltitudeM: input.goal.maxAltitudeM,
    secondaryRacesCount: input.goal.secondaryRaces?.length ?? 0,
    runsPerWeek: input.availability.runsPerWeek,
    peakWeekKm: Math.round(peakWeekKm * 10) / 10,
    level: plan.level,
    zones: plan.zones,
    phaseCounts,
    warnings: plan.warnings,
    parqFlagged,
  };
}
