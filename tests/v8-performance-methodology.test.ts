import { describe, expect, it } from "vitest";
import { summarizeIntervalsWellness } from "@/lib/integrations/intervals/client";
import { computeTrainingBlockEndDate } from "@/lib/training/date";
import {
  adaptPlan,
  classifyRunnerLevel,
  generatePlan,
  validatePlan,
} from "@/lib/training";
import type { PlanInput } from "@/types/training";

function createRoadHmInput(overrides?: Partial<PlanInput>): PlanInput {
  return {
    goal: {
      distanceM: 21_097,
      raceDate: "2027-04-11",
      targetTimeS: 6_300, // 1:45:00
      surface: "road",
    },
    fitness: {
      weeklyKm4w: 30,
      longestRunM: 13_000,
      recentRace: { distanceM: 10_000, timeS: 2_900 },
    },
    availability: {
      daysAvailable: [1, 2, 3, 5, 0],
      longRunDay: 0,
      maxMinutesByDay: { 1: 60, 2: 75, 3: 60, 5: 75, 0: 150 },
      runsPerWeek: 5,
    },
    prefs: {
      riskTolerance: "normal",
      strength: true,
      mobility: true,
    },
    startDate: "2027-01-04",
    ...overrides,
  };
}

describe("v0.8 Performance Methodology Upgrades", () => {
  it("generates Cruise Intervals, Fartlek/Interval varieties, and progressive Race-Specific Long Runs safely", () => {
    const input = createRoadHmInput();
    const plan = generatePlan(input);
    const validation = validatePlan(plan, input);

    expect(validation.valid).toBe(true);

    const allSessions = plan.weeks.flatMap((w) => w.sessions);
    const titles = new Set(allSessions.map((s) => s.title));

    expect(titles.has("Interval Ambang (Cruise)")).toBe(true);
    expect(titles.has("Long Run Progresif (Blok Pace Lomba)")).toBe(true);

    const progressiveLongRun = allSessions.find(
      (s) => s.title === "Long Run Progresif (Blok Pace Lomba)",
    );
    expect(progressiveLongRun?.isHard).toBe(false);
    expect(
      progressiveLongRun?.structure.some((st) => st.zone === "marathon"),
    ).toBe(true);
  });

  it("periodizes weekly Trail vertical gain and schedules safe Back-to-Back Long Runs for Ultra >= 45 km", () => {
    const ultraInput: PlanInput = {
      goal: {
        distanceM: 60_000,
        raceDate: "2027-05-09",
        surface: "trail",
        elevationGainM: 3_200,
        maxAltitudeM: 2_600,
      },
      fitness: {
        weeklyKm4w: 44,
        longestRunM: 18_000,
        guidanceMode: "heart_rate",
      },
      availability: {
        daysAvailable: [1, 2, 4, 5, 6, 0],
        longRunDay: 0,
        maxMinutesByDay: { 1: 70, 2: 80, 4: 75, 5: 75, 6: 140, 0: 210 },
        runsPerWeek: 5,
      },
      prefs: {
        riskTolerance: "normal",
        strength: true,
        mobility: true,
      },
      startDate: "2027-01-04",
    };

    const plan = generatePlan(ultraInput);
    const validation = validatePlan(plan, ultraInput);
    expect(validation.valid).toBe(true);

    const buildOrPeakWeeks = plan.weeks.filter(
      (w) => (w.phase === "build" || w.phase === "peak") && !w.isCutback,
    );
    const cutbackWeeks = plan.weeks.filter((w) => w.isCutback);
    const taperWeeks = plan.weeks.filter((w) => w.phase === "taper");

    expect(buildOrPeakWeeks.every((w) => (w.targetElevationM ?? 0) > 0)).toBe(
      true,
    );
    expect(
      Math.max(...buildOrPeakWeeks.map((w) => w.targetElevationM ?? 0)),
    ).toBeGreaterThan(
      Math.min(...cutbackWeeks.map((w) => w.targetElevationM ?? 0)),
    );
    expect(
      taperWeeks[taperWeeks.length - 1]?.targetElevationM ?? 0,
    ).toBeLessThan(
      Math.max(...buildOrPeakWeeks.map((w) => w.targetElevationM ?? 0)),
    );

    const allSessions = plan.weeks.flatMap((w) => w.sessions);
    const b2bSessions = allSessions.filter(
      (s) => s.title === "Lari Trail Menengah (Back-to-Back)",
    );
    expect(b2bSessions.length).toBeGreaterThan(0);
    for (const s of b2bSessions) {
      expect(s.isHard).toBe(false);
      expect(s.targetPaceLowS).toBeNull();
    }
  });

  it("distinguishes returning experienced runners from total beginners via training age", () => {
    expect(classifyRunnerLevel({ weeklyKm4w: 10, longestRunM: 5_000 })).toBe(
      "beginner",
    );
    expect(
      classifyRunnerLevel({
        weeklyKm4w: 10,
        longestRunM: 5_000,
        runningExperienceMonths: 18,
      }),
    ).toBe("intermediate");
    expect(
      classifyRunnerLevel({
        weeklyKm4w: 11,
        longestRunM: 5_000,
        previousLongestRunM: 21_097,
      }),
    ).toBe("intermediate");

    // Returning runner starts safely at current weeklyKm4w while still passing validation
    const returningInput = createRoadHmInput({
      goal: {
        distanceM: 10_000,
        raceDate: "2027-03-14",
        surface: "road",
      },
      fitness: {
        weeklyKm4w: 11,
        longestRunM: 5_000,
        runningExperienceMonths: 24,
        previousLongestRunM: 21_097,
      },
    });
    const plan = generatePlan(returningInput);
    expect(plan.level).toBe("intermediate");
    expect(plan.weeks[0]?.targetKm).toBeLessThanOrEqual(14.5);
    expect(validatePlan(plan, returningInput).valid).toBe(true);
  });

  it("auto-progresses Road pace zones safely when Easy runs show >= 5% better efficiency at calm RPE/HR", () => {
    const input = createRoadHmInput({
      fitness: {
        weeklyKm4w: 30,
        longestRunM: 13_000,
        recentRace: { distanceM: 10_000, timeS: 3_600 }, // 60:00 10K
        hrZonesSource: "custom",
        customHrZones: {
          easy: { zoneNumber: 2, minBpm: 125, maxBpm: 142 },
          marathon: { zoneNumber: 3, minBpm: 143, maxBpm: 155 },
          threshold: { zoneNumber: 4, minBpm: 156, maxBpm: 168 },
          interval: { zoneNumber: 5, minBpm: 169, maxBpm: 185 },
        },
      },
    });
    const plan = generatePlan(input);
    const week1 = plan.weeks[0]!;
    const runSessions = week1.sessions.filter(
      (s) => s.type === "easy" || s.type === "long_run",
    );
    const easyFastSec = plan.zones.zones.easy.fastSecPerKm;
    const muchFasterSecPerKm = Math.round(easyFastSec * 0.88); // 12% faster at calm RPE & Z2 HR

    const adapted = adaptPlan({
      plan,
      input,
      currentWeekIndex: 1,
      evaluationDateIso: week1.startDate,
      logs: week1.sessions
        .filter((s) => s.plannedDistanceM > 0)
        .map((s) => ({
          sessionId: s.id,
          date: s.date,
          actualDistanceM: s.plannedDistanceM,
          actualDurationS: runSessions.some((r) => r.id === s.id)
            ? Math.round((s.plannedDistanceM / 1000) * muchFasterSecPerKm)
            : s.plannedDurationS,
          rpe: 3,
          avgHr: 136,
          feeling: "good",
          source: "file_import",
        })),
    });

    expect(adapted.actions).toContain("recalibrate_zones");
    expect(adapted.updatedPlan.zones.vdot).toBeGreaterThan(
      plan.zones.vdot ?? 0,
    );
    expect(adapted.updatedPlan.zones.hrZonesSource).toBe("custom");
    expect(adapted.updatedPlan.zones.zones.easy.targetHr?.maxBpm).toBe(142);
    expect(adapted.validation.valid).toBe(true);
  });

  it("downgrades next hard session when morning wellness flags elevated RHR, low HRV, or short sleep", () => {
    const input = createRoadHmInput();
    const plan = generatePlan(input);
    const week1 = plan.weeks[0]!;

    const adapted = adaptPlan({
      plan,
      input,
      currentWeekIndex: 1,
      evaluationDateIso: week1.startDate,
      logs: [
        {
          sessionId: week1.sessions[0]?.id,
          date: week1.startDate,
          actualDistanceM: week1.sessions[0]?.plannedDistanceM || 6_000,
          actualDurationS: week1.sessions[0]?.plannedDurationS || 2_400,
          rpe: 4,
          feeling: "okay",
          source: "file_import",
        },
      ],
      morningWellness: {
        wellnessDate: week1.startDate,
        restingHrLatest: 62,
        restingHrBaseline: 52,
        hrvRmssd: 38,
        hrvBaseline: 55,
        sleepSecs: 17_000, // ~4.7h
      },
    });

    expect(adapted.actions).toContain("downgrade_hard_to_easy");
    expect(adapted.reason).toContain("Durasi Tidur");
    expect(adapted.reason).toContain("Detak Jantung Istirahat");
    expect(adapted.validation.valid).toBe(true);
  });

  it("summarizes Intervals.icu /wellness rows with 14-day baselines cleanly", () => {
    expect(summarizeIntervalsWellness([])).toBeNull();

    const summary = summarizeIntervalsWellness([
      { id: "2026-12-10", restingHR: 52, hrv: 60, sleepSecs: 26_000 },
      { id: "2026-12-11", restingHR: 54, hrv: 58, sleepSecs: 25_000 },
      { id: "2026-12-12", restingHR: 50, hrv: 62, sleepSecs: 27_000 },
      { id: "2026-12-13", restingHR: 58, hrv: 46, sleepSecs: 18_500 },
    ]);

    expect(summary).toEqual({
      wellnessDate: "2026-12-13",
      restingHrLatest: 58,
      restingHrBaseline: 52,
      hrvRmssd: 46,
      hrvBaseline: 60,
      sleepSecs: 18_500,
    });
  });

  it("rotates diverse speed & threshold sessions (Cruise, Tempo Progresif, Fartlek, Piramida, Repetisi) across HM & 10K Road plans", () => {
    const hmInput = createRoadHmInput({
      goal: {
        distanceM: 21_097,
        raceDate: "2027-04-25",
        targetTimeS: 6_300,
        surface: "road",
      },
      fitness: {
        weeklyKm4w: 48, // advanced -> tests both qOrder 0 and qOrder 1 slots
        longestRunM: 18_000,
        recentRace: { distanceM: 10_000, timeS: 2_700 },
      },
    });
    const hmPlan = generatePlan(hmInput);
    expect(validatePlan(hmPlan, hmInput).violations).toEqual([]);

    const hmTitles = new Set(
      hmPlan.weeks.flatMap((w) => w.sessions.map((s) => s.title)),
    );
    expect(hmTitles.has("Interval Ambang (Cruise)")).toBe(true);
    expect(hmTitles.has("Fartlek Variasi Kecepatan")).toBe(true);
    expect(hmTitles.has("Interval Piramida Kecepatan")).toBe(true);
    expect(hmTitles.has("Tempo Progresif")).toBe(true);
    expect(hmTitles.has("Repetisi Pace Lomba")).toBe(true);

    const pyramidSession = hmPlan.weeks
      .flatMap((w) => w.sessions)
      .find((s) => s.title === "Interval Piramida Kecepatan");
    expect(pyramidSession).toBeDefined();
    const pyramidRungs =
      pyramidSession?.structure.filter((st) => st.zone === "interval") ?? [];
    expect(pyramidRungs.length).toBeGreaterThanOrEqual(4);
  });

  it("rotates speed sessions safely for Beginners from Week 5+ without triggering RULE_07", () => {
    const beginnerInput = createRoadHmInput({
      goal: {
        distanceM: 10_000,
        raceDate: "2027-03-28",
        surface: "road",
      },
      fitness: {
        weeklyKm4w: 10,
        longestRunM: 4_000,
      },
      availability: {
        daysAvailable: [1, 3, 0],
        longRunDay: 0,
        maxMinutesByDay: { 1: 60, 3: 60, 0: 120 },
        runsPerWeek: 3,
      },
    });
    const plan = generatePlan(beginnerInput);
    expect(plan.level).toBe("beginner");
    expect(validatePlan(plan, beginnerInput).violations).toEqual([]);

    const preW5Quality = plan.weeks
      .filter((w) => w.weekIndex < 5)
      .flatMap((w) => w.sessions)
      .filter(
        (s) => s.type === "interval" || (s.isHard && (s.targetRpe ?? 0) >= 8),
      );
    expect(preW5Quality).toHaveLength(0);

    const w5PlusTitles = new Set(
      plan.weeks
        .filter((w) => w.weekIndex >= 5)
        .flatMap((w) => w.sessions.map((s) => s.title)),
    );
    expect(w5PlusTitles.size).toBeGreaterThanOrEqual(2);
  });

  it("rotates Trail hill repeats, Trail fartlek, and hilly threshold without exposing target pace", () => {
    const trailInput = createRoadHmInput({
      goal: {
        distanceM: 35_000,
        raceDate: "2027-04-25",
        surface: "trail",
        elevationGainM: 1_800,
      },
      fitness: {
        weeklyKm4w: 36,
        longestRunM: 15_000,
        guidanceMode: "heart_rate",
      },
    });
    const plan = generatePlan(trailInput);
    expect(validatePlan(plan, trailInput).violations).toEqual([]);

    const trailQuality = plan.weeks
      .flatMap((w) => w.sessions)
      .filter(
        (s) =>
          s.type === "tempo" ||
          s.type === "interval" ||
          s.type === "hill_strides",
      );
    const trailTitles = new Set(trailQuality.map((s) => s.title));
    expect(trailTitles.has("Latihan Tanjakan Berulang")).toBe(true);
    expect(trailTitles.has("Fartlek Trail Variasi Usaha")).toBe(true);
    for (const s of trailQuality) {
      expect(s.targetPaceLowS).toBeNull();
      expect(s.targetPaceHighS).toBeNull();
    }
  });

  it("computeTrainingBlockEndDate matches generatePlan block end dates exactly for 8, 10, 12, and 16 weeks", () => {
    for (const weeks of [8, 10, 12, 16] as const) {
      const startIso = "2026-12-14";
      const expectedEnd = computeTrainingBlockEndDate(startIso, weeks);
      const plan = generatePlan(
        createRoadHmInput({
          startDate: startIso,
          goal: { distanceM: 10_000, surface: "road" },
          blockWeeks: weeks,
        }),
      );
      expect(plan.endDate).toBe(expectedEnd);
      expect(plan.weeks).toHaveLength(weeks);
    }
  });
});
