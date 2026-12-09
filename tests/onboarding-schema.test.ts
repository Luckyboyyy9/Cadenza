import { describe, expect, it } from "vitest";
import {
  isParqFlagged,
  onboardingPayloadSchema,
  toPlanInput,
  validateOnboardingDates,
  type OnboardingPayload,
} from "@/lib/training/onboarding-schema";
import { previewOnboardingPlan } from "@/services/onboarding.service";

function makeValidPayload(
  overrides: Partial<OnboardingPayload> = {},
): OnboardingPayload {
  return {
    distancePreset: "10k",
    customDistanceKm: 15,
    hasRaceDate: false,
    raceDate: "2027-02-21",
    blockWeeks: 10,
    hasTargetTime: true,
    targetTimeS: 3_300,
    fitnessPreset: "intermediate",
    weeklyKm4w: 25,
    longestRunKm: 10,
    hasRecentRace: true,
    recentRacePreset: "5k",
    recentRaceTimeS: 1_560,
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
    ...overrides,
  };
}

describe("onboardingPayloadSchema & toPlanInput", () => {
  it("accepts a valid onboarding payload and anchors startDate to todayIso", () => {
    const payload = makeValidPayload();
    const parsed = onboardingPayloadSchema.safeParse(payload);
    expect(parsed.success).toBe(true);

    const input = toPlanInput(payload, "2026-12-09");
    expect(input.startDate).toBe("2026-12-09");
    expect(input.goal.distanceM).toBe(10_000);
    expect(input.fitness.longestRunM).toBe(10_000);
    expect(input.availability.maxMinutesByDay[1]).toBe(60);
    expect(input.availability.maxMinutesByDay[0]).toBeUndefined();
  });

  it("forces conservative risk tolerance when any PAR-Q item is flagged", () => {
    const payload = makeValidPayload({
      riskTolerance: "aggressive",
      parqAnswers: {
        chestPain: false,
        dizziness: false,
        jointPain: true,
        medicalCondition: false,
      },
    });
    expect(isParqFlagged(payload.parqAnswers)).toBe(true);

    const input = toPlanInput(payload, "2026-12-09");
    expect(input.prefs.riskTolerance).toBe("conservative");
  });

  it("rejects runsPerWeek exceeding daysAvailable length", () => {
    const payload = makeValidPayload({
      daysAvailable: [1, 4, 0],
      runsPerWeek: 5,
    });
    const parsed = onboardingPayloadSchema.safeParse(payload);
    expect(parsed.success).toBe(false);
  });

  it("rejects when longRunDay is missing from daysAvailable", () => {
    const payload = makeValidPayload({
      daysAvailable: [1, 3, 5],
      longRunDay: 0,
      runsPerWeek: 3,
    });
    const parsed = onboardingPayloadSchema.safeParse(payload);
    expect(parsed.success).toBe(false);
  });

  it("rejects when non-medical disclaimer is not accepted", () => {
    const payload = {
      ...makeValidPayload(),
      disclaimerAccepted: false,
    };
    const parsed = onboardingPayloadSchema.safeParse(payload);
    expect(parsed.success).toBe(false);
  });

  it("rejects race dates sooner than 14 days or farther than 540 days", () => {
    const tooSoon = makeValidPayload({
      hasRaceDate: true,
      raceDate: "2026-12-15",
    });
    expect(validateOnboardingDates(tooSoon, "2026-12-09")).not.toBeNull();

    const tooFar = makeValidPayload({
      hasRaceDate: true,
      raceDate: "2029-01-01",
    });
    expect(validateOnboardingDates(tooFar, "2026-12-09")).not.toBeNull();

    const validDated = makeValidPayload({
      hasRaceDate: true,
      raceDate: "2027-02-28",
    });
    expect(validateOnboardingDates(validDated, "2026-12-09")).toBeNull();
  });

  it("generates validated plan previews for VDOT benchmark and RPE fallback modes", () => {
    const vdotPreview = previewOnboardingPlan(
      makeValidPayload({ hasRaceDate: true, raceDate: "2027-02-28" }),
      "2026-12-09",
    );
    expect(vdotPreview.summary.totalWeeks).toBeGreaterThanOrEqual(8);
    expect(vdotPreview.summary.zones.source).toBe("vdot");
    expect(vdotPreview.summary.zones.vdot).toBeGreaterThan(20);

    const rpeFallbackPreview = previewOnboardingPlan(
      makeValidPayload({
        distancePreset: "5k",
        hasRaceDate: false,
        blockWeeks: 8,
        hasTargetTime: false,
        targetTimeS: undefined,
        fitnessPreset: "beginner",
        weeklyKm4w: 8,
        longestRunKm: 3,
        hasRecentRace: false,
        recentRaceTimeS: undefined,
        daysAvailable: [2, 4, 6],
        longRunDay: 6,
        runsPerWeek: 3,
      }),
      "2026-12-09",
    );
    expect(rpeFallbackPreview.summary.zones.source).toBe("rpe_fallback");
    expect(rpeFallbackPreview.summary.totalWeeks).toBe(8);
  });
});
