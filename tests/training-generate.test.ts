import { describe, it, expect } from "vitest";
import type { PlanInput } from "@/types/training";
import { classifyRunnerLevel, generatePlan } from "@/lib/training/generate";
import { validatePlan } from "@/lib/training/validate";
import { addDaysIso } from "@/lib/training/date";

const RACE_DISTANCES = [
  { name: "5K", distanceM: 5_000, weeks: 8 },
  { name: "10K", distanceM: 10_000, weeks: 10 },
  { name: "Half Marathon", distanceM: 21_097, weeks: 12 },
  { name: "Marathon", distanceM: 42_195, weeks: 16 },
] as const;

const RUNNER_PROFILES = [
  {
    name: "beginner" as const,
    weeklyKm4w: 10,
    longestRunM: 4_000,
    runsPerWeek: 3,
    daysAvailable: [1, 3, 0],
    recentRace: undefined,
  },
  {
    name: "intermediate" as const,
    weeklyKm4w: 28,
    longestRunM: 10_000,
    runsPerWeek: 4,
    daysAvailable: [1, 3, 5, 0],
    recentRace: { distanceM: 10_000, timeS: 3000 },
  },
  {
    name: "advanced" as const,
    weeklyKm4w: 55,
    longestRunM: 18_000,
    runsPerWeek: 5,
    daysAvailable: [1, 2, 4, 5, 0],
    recentRace: { distanceM: 10_000, timeS: 2400 },
  },
] as const;

describe("Prompt 1.3 — generatePlan() Matrix & Validation Guarantee", () => {
  it("classifies beginner, intermediate, and advanced runners correctly", () => {
    expect(classifyRunnerLevel({ weeklyKm4w: 8, longestRunM: 3000 })).toBe(
      "beginner",
    );
    expect(classifyRunnerLevel({ weeklyKm4w: 25, longestRunM: 10000 })).toBe(
      "intermediate",
    );
    expect(classifyRunnerLevel({ weeklyKm4w: 52, longestRunM: 20000 })).toBe(
      "advanced",
    );
  });

  for (const race of RACE_DISTANCES) {
    for (const profile of RUNNER_PROFILES) {
      it(`generates a 100% validatePlan()-compliant plan for ${race.name} (${profile.name})`, () => {
        const startDate = "2026-06-01"; // Monday
        const raceDate = addDaysIso(startDate, race.weeks * 7 - 1); // Sunday of final week

        const input: PlanInput = {
          goal: {
            distanceM: race.distanceM,
            raceDate,
          },
          fitness: {
            weeklyKm4w: profile.weeklyKm4w,
            longestRunM: profile.longestRunM,
            recentRace: profile.recentRace,
          },
          availability: {
            daysAvailable: [...profile.daysAvailable],
            longRunDay: 0,
            maxMinutesByDay: { 1: 60, 2: 60, 3: 60, 4: 60, 5: 60, 0: 180 },
            runsPerWeek: profile.runsPerWeek,
          },
          prefs: {
            riskTolerance: "normal",
            strength: true,
            mobility: true,
          },
          startDate,
        };

        const plan = generatePlan(input);
        expect(plan.level).toBe(profile.name);
        expect(plan.weeks.length).toBe(race.weeks);

        const validation = validatePlan(plan, input);
        expect(validation.violations).toEqual([]);
        expect(validation.valid).toBe(true);
      });
    }
  }

  it("generates a valid 10-week fitness block when no raceDate is provided", () => {
    const input: PlanInput = {
      goal: { distanceM: 10_000 },
      fitness: { weeklyKm4w: 22, longestRunM: 8_000 },
      availability: {
        daysAvailable: [1, 3, 5, 0],
        longRunDay: 0,
        maxMinutesByDay: { 1: 50, 3: 50, 5: 50, 0: 90 },
        runsPerWeek: 4,
      },
      prefs: { riskTolerance: "conservative", strength: true, mobility: true },
      startDate: "2026-06-01",
      blockWeeks: 10,
    };

    const plan = generatePlan(input);
    expect(plan.weeks.length).toBe(10);
    expect(plan.weeks.some((w) => w.isCutback)).toBe(true);
    expect(validatePlan(plan, input).violations).toEqual([]);
  });

  it("emits a conservative warning when raceDate is shorter than minimum recommended weeks", () => {
    const startDate = "2026-06-01";
    const raceDate = addDaysIso(startDate, 5 * 7 - 1); // 5 weeks for Half Marathon (min 10)
    const input: PlanInput = {
      goal: { distanceM: 21_097, raceDate },
      fitness: { weeklyKm4w: 30, longestRunM: 14_000 },
      availability: {
        daysAvailable: [1, 3, 5, 0],
        longRunDay: 0,
        maxMinutesByDay: { 1: 60, 3: 60, 5: 60, 0: 140 },
        runsPerWeek: 4,
      },
      prefs: { riskTolerance: "normal", strength: true, mobility: false },
      startDate,
    };

    const plan = generatePlan(input);
    expect(plan.warnings.length).toBeGreaterThan(0);
    expect(validatePlan(plan, input).violations).toEqual([]);
  });

  it("pairs strength and mobility onto safe Easy Run days instead of creating isolated workout-only rest days", () => {
    const input: PlanInput = {
      goal: { distanceM: 10_000 },
      fitness: { weeklyKm4w: 24, longestRunM: 8_000 },
      availability: {
        daysAvailable: [1, 2, 3, 4, 5, 0],
        longRunDay: 0,
        maxMinutesByDay: { 1: 60, 2: 60, 3: 60, 4: 60, 5: 60, 0: 120 },
        runsPerWeek: 5,
      },
      prefs: { riskTolerance: "normal", strength: true, mobility: true },
      startDate: "2026-12-09",
      blockWeeks: 10,
    };

    const plan = generatePlan(input);
    const w1 = plan.weeks[0]!;
    const strengthSessions = w1.sessions.filter((s) => s.type === "strength");
    const mobilitySessions = w1.sessions.filter((s) => s.type === "mobility");

    expect(strengthSessions.length).toBeGreaterThanOrEqual(1);
    expect(mobilitySessions.length).toBeGreaterThanOrEqual(1);

    for (const s of [...strengthSessions, ...mobilitySessions]) {
      const sameDayEasy = w1.sessions.some(
        (other) =>
          other.date === s.date &&
          (other.type === "easy" || other.type === "recovery"),
      );
      expect(sameDayEasy).toBe(true);
    }

    expect(validatePlan(plan, input).violations).toEqual([]);
  });

  for (const runsPerWeek of [4, 5] as const) {
    it(`enforces per-account 5 km run & 10 km long-run floors across all weeks (${runsPerWeek}x/wk, HR-calibrated)`, () => {
      const input: PlanInput = {
        goal: { distanceM: 10_000 },
        fitness: {
          weeklyKm4w: 25,
          longestRunM: 10_000,
          hrMax: 216,
          hrRest: 51,
          guidanceMode: "heart_rate",
          easyPaceSecPerKm: 530, // ~8:50/km
        },
        availability: {
          daysAvailable: [0, 2, 3, 4, 5, 6],
          longRunDay: 0,
          maxMinutesByDay: { 2: 60, 3: 60, 4: 60, 5: 60, 6: 60 },
          runsPerWeek,
        },
        prefs: {
          riskTolerance: "normal",
          strength: true,
          mobility: true,
          minRunDistanceM: 5_000,
          minLongRunDistanceM: 10_000,
        },
        startDate: "2026-12-09",
        blockWeeks: 10,
      };

      const plan = generatePlan(input);
      expect(validatePlan(plan, input).violations).toEqual([]);

      const runSessions = plan.weeks.flatMap((w) =>
        w.sessions.filter(
          (s) =>
            s.type === "easy" ||
            s.type === "tempo" ||
            s.type === "interval" ||
            s.type === "hill_strides" ||
            s.type === "recovery" ||
            s.type === "long_run",
        ),
      );
      expect(runSessions.length).toBeGreaterThan(0);

      for (const s of runSessions) {
        expect(s.plannedDistanceM).toBeGreaterThanOrEqual(5_000);
        if (s.type === "long_run") {
          expect(s.plannedDistanceM).toBeGreaterThanOrEqual(10_000);
        }
      }
    });
  }

  it("ramps safely without Rule 1 spikes when low 10 km/wk baseline has 5 km / 10 km floors", () => {
    const input: PlanInput = {
      goal: { distanceM: 10_000 },
      fitness: {
        weeklyKm4w: 10,
        longestRunM: 10_000,
        hrMax: 216,
        hrRest: 51,
        guidanceMode: "heart_rate",
        easyPaceSecPerKm: 525,
      },
      availability: {
        daysAvailable: [0, 1, 3, 5],
        longRunDay: 0,
        maxMinutesByDay: { 1: 60, 3: 60, 5: 60 },
        runsPerWeek: 4,
      },
      prefs: {
        riskTolerance: "normal",
        strength: true,
        mobility: true,
        minRunDistanceM: 5_000,
        minLongRunDistanceM: 10_000,
      },
      startDate: "2026-12-09",
      blockWeeks: 10,
    };

    const plan = generatePlan(input);
    expect(validatePlan(plan, input).violations).toEqual([]);
  });

  it("anchors all training weeks strictly Monday–Sunday to match Strava weekly mileage even when starting mid-week", () => {
    const input: PlanInput = {
      goal: { distanceM: 10_000 },
      fitness: { weeklyKm4w: 25, longestRunM: 10_000 },
      availability: {
        daysAvailable: [0, 2, 3, 4, 5, 6],
        longRunDay: 0,
        maxMinutesByDay: { 2: 60, 3: 60, 4: 60, 5: 60, 6: 60 },
        runsPerWeek: 4,
      },
      prefs: {
        riskTolerance: "normal",
        strength: true,
        mobility: true,
        minRunDistanceM: 5_000,
        minLongRunDistanceM: 10_000,
      },
      startDate: "2026-12-09", // Wednesday
      blockWeeks: 10,
    };

    const plan = generatePlan(input);
    expect(plan.weeks[0]?.startDate).toBe("2026-12-07"); // Monday
    expect(plan.weeks[1]?.startDate).toBe("2026-12-14"); // Monday

    for (const w of plan.weeks) {
      const wStart = w.startDate;
      const wEnd = addDaysIso(wStart, 6);
      for (const s of w.sessions) {
        expect(s.date >= wStart && s.date <= wEnd).toBe(true);
        if (w.weekIndex === 1) {
          expect(s.date >= input.startDate).toBe(true);
        }
      }
    }
    expect(validatePlan(plan, input).violations).toEqual([]);
  });

  it("rounds non-race training sessions cleanly to whole 1 km increments (e.g. 6 km instead of 5,8 km) while staying 100% valid", () => {
    const input: PlanInput = {
      goal: { distanceM: 21_097 },
      fitness: {
        weeklyKm4w: 35,
        longestRunM: 12_000,
        hrMax: 216,
        hrRest: 51,
        guidanceMode: "heart_rate",
        easyPaceSecPerKm: 533,
      },
      availability: {
        daysAvailable: [0, 2, 3, 4, 5],
        longRunDay: 0,
        maxMinutesByDay: { 2: 65, 3: 65, 4: 65, 5: 65 },
        runsPerWeek: 5,
      },
      prefs: {
        riskTolerance: "normal",
        strength: true,
        mobility: true,
        minRunDistanceM: 5_000,
        minLongRunDistanceM: 10_000,
      },
      startDate: "2026-12-14",
      blockWeeks: 12,
    };

    const plan = generatePlan(input);
    expect(validatePlan(plan, input).violations).toEqual([]);

    const runSessions = plan.weeks.flatMap((w) =>
      w.sessions.filter(
        (s) =>
          s.type === "easy" ||
          s.type === "tempo" ||
          s.type === "interval" ||
          s.type === "hill_strides" ||
          s.type === "recovery" ||
          s.type === "long_run",
      ),
    );
    expect(runSessions.length).toBeGreaterThan(0);

    for (const s of runSessions) {
      expect(s.plannedDistanceM % 1_000).toBe(0);
      if (s.structure.length > 0 && s.type !== "race") {
        const stepSum = s.structure.reduce(
          (acc, st) => acc + (st.distanceM ?? 0) * Math.max(1, st.repeats ?? 1),
          0,
        );
        expect(Math.abs(stepSum - s.plannedDistanceM)).toBeLessThanOrEqual(300);
      }
    }

    for (const w of plan.weeks) {
      expect(Number.isInteger(w.targetKm)).toBe(true);
    }
  });
});
