import { describe, expect, it } from "vitest";
import { generatePlan, validatePlan } from "@/lib/training";
import {
  findIndonesianEventById,
  getIndonesianEventsBySurface,
  INDONESIA_RUNNING_EVENTS,
} from "@/lib/training/indonesia-events";
import {
  onboardingPayloadSchema,
  toPlanInput,
  validateOnboardingDates,
  type OnboardingPayload,
} from "@/lib/training/onboarding-schema";
import type { PlanInput } from "@/types/training";

function createBasePlanInput(overrides?: Partial<PlanInput>): PlanInput {
  return {
    goal: {
      distanceM: 21_097,
      raceDate: "2027-03-14",
      surface: "road",
    },
    fitness: {
      weeklyKm4w: 32,
      longestRunM: 12_000,
      recentRace: { distanceM: 10_000, timeS: 3_300 },
      guidanceMode: "heart_rate",
    },
    availability: {
      daysAvailable: [1, 3, 5, 6, 0],
      longRunDay: 0,
      maxMinutesByDay: { 1: 75, 3: 75, 5: 75, 6: 90 },
      runsPerWeek: 4,
    },
    prefs: {
      riskTolerance: "normal",
      strength: true,
      mobility: true,
    },
    startDate: "2026-12-09",
    ...overrides,
  };
}

describe("Indonesian Running Events Catalog (v0.6)", () => {
  it("contains both Road and Trail major Indonesian running events with valid metadata", () => {
    const road = getIndonesianEventsBySurface("road");
    const trail = getIndonesianEventsBySurface("trail");

    expect(road.length).toBeGreaterThanOrEqual(7);
    expect(trail.length).toBeGreaterThanOrEqual(8);
    expect(INDONESIA_RUNNING_EVENTS.length).toBe(road.length + trail.length);

    const borobudur = findIndonesianEventById("borobudur-marathon");
    expect(borobudur?.surface).toBe("road");
    expect(borobudur?.distances.some((d) => d.distanceM === 42_195)).toBe(true);

    const rinjani = findIndonesianEventById("rinjani-100");
    expect(rinjani?.surface).toBe("trail");
    expect(rinjani?.distances.some((d) => (d.elevationGainM ?? 0) > 2000)).toBe(
      true,
    );
  });
});

describe("Road vs Trail Plan Generation (v0.6)", () => {
  it("generates a validated Trail plan with Time-on-Feet long runs, uphill priority, and eccentric strength", () => {
    const input = createBasePlanInput({
      goal: {
        distanceM: 50_000,
        raceDate: "2027-03-14",
        surface: "trail",
        eventName: "Rinjani 100",
        elevationGainM: 3200,
      },
    });

    const plan = generatePlan(input);
    const validation = validatePlan(plan, input);
    expect(validation.valid).toBe(true);

    expect(plan.warnings.some((w) => w.includes("Time on Feet"))).toBe(true);

    const allSessions = plan.weeks.flatMap((w) => w.sessions);
    expect(
      allSessions.some((s) =>
        s.title.includes("Long Run Trail (Time on Feet)"),
      ),
    ).toBe(true);
    expect(allSessions.some((s) => s.title.includes("Tanjakan"))).toBe(true);
    expect(
      allSessions.some((s) =>
        s.title.includes("Latihan Kekuatan & Stabilitas Trail"),
      ),
    ).toBe(true);
  });
});

describe("Multi-Race Support (A-Race + B/C Secondary Races)", () => {
  it("integrates a tune_up B-Race with mini-taper and post-race recovery spacing while passing validatePlan()", () => {
    const input = createBasePlanInput({
      goal: {
        distanceM: 21_097,
        raceDate: "2027-03-14",
        surface: "road",
        eventName: "Jakarta Half Marathon",
        secondaryRaces: [
          {
            id: "b-race-10k",
            name: "Semarang 10K",
            date: "2027-01-24",
            distanceM: 10_000,
            priority: "tune_up",
            surface: "road",
          },
        ],
      },
    });

    const plan = generatePlan(input);
    const validation = validatePlan(plan, input);
    expect(validation.valid).toBe(true);

    const bRaceWeek = plan.weeks.find((w) =>
      w.sessions.some((s) => s.type === "race" && s.date === "2027-01-24"),
    );
    expect(bRaceWeek).toBeDefined();

    const bRaceSession = bRaceWeek!.sessions.find(
      (s) => s.type === "race" && s.date === "2027-01-24",
    );
    expect(bRaceSession?.title).toContain("Lomba Uji Coba: Semarang 10K");
    expect(bRaceSession?.isHard).toBe(true);

    // No quality/hard running workout within 3 days before or 4 days after the B-Race
    const allSessions = plan.weeks.flatMap((w) => w.sessions);
    const nearbyHard = allSessions.filter(
      (s) =>
        s.id !== bRaceSession!.id &&
        s.isHard &&
        s.date >= "2027-01-21" &&
        s.date <= "2027-01-28",
    );
    expect(nearbyHard).toHaveLength(0);
  });

  it("integrates a fun_run C-Race without turning it into a hard workout", () => {
    const input = createBasePlanInput({
      goal: {
        distanceM: 21_097,
        raceDate: "2027-03-14",
        surface: "road",
        secondaryRaces: [
          {
            id: "c-race-5k",
            name: "Fun Run Akhir Pekan",
            date: "2027-01-17",
            distanceM: 5_000,
            priority: "fun_run",
            surface: "road",
          },
        ],
      },
    });

    const plan = generatePlan(input);
    const validation = validatePlan(plan, input);
    expect(validation.valid).toBe(true);

    const cSession = plan.weeks
      .flatMap((w) => w.sessions)
      .find((s) => s.type === "race" && s.date === "2027-01-17");
    expect(cSession?.isHard).toBe(false);
    expect(cSession?.targetRpe).toBe(4);
    expect(cSession?.title).toContain("Lomba Santai");
  });

  it("rejects secondary races that are too close to the A-Race or another secondary race", () => {
    const basePayload: OnboardingPayload = {
      distancePreset: "42k",
      customDistanceKm: 42.2,
      surface: "road",
      hasRaceDate: true,
      raceDate: "2027-03-14",
      blockWeeks: 10,
      hasTargetTime: false,
      fitnessPreset: "intermediate",
      weeklyKm4w: 30,
      longestRunKm: 12,
      hasRecentRace: false,
      recentRacePreset: "5k",
      daysAvailable: [1, 3, 5, 0],
      longRunDay: 0,
      weekdayMaxMinutes: 60,
      runsPerWeek: 4,
      includeStrength: true,
      includeMobility: true,
      riskTolerance: "normal",
      parqAnswers: {
        chestPain: false,
        dizziness: false,
        jointPain: false,
        medicalCondition: false,
      },
      disclaimerAccepted: true,
      secondaryRaces: [
        {
          id: "too-close-main",
          name: "Race Terlalu Dekat",
          date: "2027-03-12",
          distanceM: 10_000,
          priority: "tune_up",
          surface: "road",
        },
      ],
    };

    const parsed = onboardingPayloadSchema.safeParse(basePayload);
    expect(parsed.success).toBe(true);
    expect(validateOnboardingDates(basePayload, "2026-12-09")).toContain(
      "minimal 5 hari sebelum Lomba Utama",
    );

    const clashPayload: OnboardingPayload = {
      ...basePayload,
      secondaryRaces: [
        {
          id: "r1",
          name: "Race Satu",
          date: "2027-01-24",
          distanceM: 10_000,
          priority: "tune_up",
          surface: "road",
        },
        {
          id: "r2",
          name: "Race Dua",
          date: "2027-01-26",
          distanceM: 5_000,
          priority: "fun_run",
          surface: "road",
        },
      ],
    };
    expect(validateOnboardingDates(clashPayload, "2026-12-09")).toContain(
      "minimal 4 hari",
    );

    const validInput = toPlanInput(
      {
        ...basePayload,
        surface: "trail",
        elevationGainM: 2500,
        secondaryRaces: [
          {
            id: "r1",
            name: "Tahura Trail",
            date: "2027-01-24",
            distanceM: 17_000,
            priority: "tune_up",
            surface: "trail",
          },
        ],
      },
      "2026-12-09",
    );
    expect(validInput.goal.surface).toBe("trail");
    expect(validInput.goal.elevationGainM).toBe(2500);
    expect(validInput.goal.secondaryRaces).toHaveLength(1);
  });
});
