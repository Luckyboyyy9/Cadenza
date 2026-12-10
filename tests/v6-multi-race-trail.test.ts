import { describe, expect, it } from "vitest";
import {
  checkPlanFeasibility,
  generatePlan,
  validatePlan,
} from "@/lib/training";
import {
  findIndonesianCityByKey,
  INDONESIA_CITIES,
  resolveWeatherCityLocation,
} from "@/lib/training/indonesia-cities";
import {
  findIndonesianEventById,
  getIndonesianEventsBySurface,
  INDONESIA_RUNNING_EVENTS,
  resolveIndonesianEventRaceDate,
} from "@/lib/training/indonesia-events";
import {
  onboardingPayloadSchema,
  toPlanInput,
  validateOnboardingDates,
  type OnboardingPayload,
} from "@/lib/training/onboarding-schema";
import {
  buildProgressBundle,
  buildWeeklyCoachDigest,
} from "@/lib/training/progress";
import { buildRaceReports } from "@/lib/training/progress-v5";
import { buildRaceDayPlan } from "@/lib/training/race-planner";
import { archiveActivePlanAndGoal } from "@/services/onboarding.service";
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
    expect(INDONESIA_RUNNING_EVENTS).toHaveLength(19);
    expect(INDONESIA_RUNNING_EVENTS.length).toBe(road.length + trail.length);

    for (const ev of INDONESIA_RUNNING_EVENTS) {
      expect(ev.name.length).toBeGreaterThan(2);
      expect(["road", "trail"]).toContain(ev.surface);
      expect(ev.distances.length).toBeGreaterThanOrEqual(1);
      expect(ev.lastVerified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(ev.officialUrl).toMatch(/^https:\/\//);
      expect(["confirmed", "estimated", "tbd"]).toContain(ev.dateStatus);
      if (ev.nextRaceDate !== null) {
        expect(ev.nextRaceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
      if (ev.surface === "trail") {
        expect(typeof ev.maxAltitudeM).toBe("number");
        expect(ev.maxAltitudeM).toBeGreaterThan(0);
      }
    }

    // Verify official CTC 2027 categories (18K replaced 15K) & auto date resolution
    const ctc = findIndonesianEventById("ctc-night-trail");
    expect(ctc).toBeDefined();
    expect(ctc?.distances.some((d) => d.label === "18K")).toBe(true);
    expect(ctc?.distances.some((d) => d.label === "15K")).toBe(false);
    expect(resolveIndonesianEventRaceDate(ctc!, 17_200, "2026-12-24")).toEqual({
      raceDate: "2027-02-07",
      status: "confirmed",
    });
    expect(resolveIndonesianEventRaceDate(ctc!, 102_500, "2026-12-24")).toEqual(
      { raceDate: "2027-02-06", status: "confirmed" },
    );

    // Verify TBD event returns null raceDate rather than guessing a date
    const maybank = findIndonesianEventById("maybank-marathon");
    expect(maybank?.dateStatus).toBe("tbd");
    expect(
      resolveIndonesianEventRaceDate(maybank!, 21_097, "2026-12-24"),
    ).toEqual({ raceDate: null, status: "tbd" });

    const borobudur = findIndonesianEventById("borobudur-marathon");
    expect(borobudur?.surface).toBe("road");
    expect(borobudur?.distances.some((d) => d.distanceM === 42_195)).toBe(true);
    expect(
      resolveIndonesianEventRaceDate(borobudur!, 42_195, "2026-12-24"),
    ).toEqual({ raceDate: "2027-11-14", status: "confirmed" });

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

    expect(plan.warnings.some((w) => w.includes("Lari Berbasis Waktu"))).toBe(
      true,
    );

    const allSessions = plan.weeks.flatMap((w) => w.sessions);
    expect(
      allSessions.some((s) =>
        s.title.includes("Lari Panjang Trail (Berbasis Waktu)"),
      ),
    ).toBe(true);
    // FR-49b: Zero target pace on any Trail session or step
    for (const s of allSessions) {
      expect(s.targetPaceLowS).toBeNull();
      expect(s.targetPaceHighS).toBeNull();
      for (const st of s.structure) {
        expect(st.targetPaceLowS).toBeUndefined();
        expect(st.targetPaceHighS).toBeUndefined();
      }
    }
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
      "minimal 14 hari sebelum Lomba Utama",
    );

    const longSecondaryPayload: OnboardingPayload = {
      ...basePayload,
      secondaryRaces: [
        {
          id: "hm-too-close",
          name: "HM Uji Coba",
          date: "2027-02-25",
          distanceM: 21_097,
          priority: "tune_up",
          surface: "road",
        },
      ],
    };
    expect(
      validateOnboardingDates(longSecondaryPayload, "2026-12-09"),
    ).toContain("minimal 21 hari sebelum Lomba Utama");

    const longerThanMainPayload: OnboardingPayload = {
      ...basePayload,
      distancePreset: "10k",
      customDistanceKm: 10,
      secondaryRaces: [
        {
          id: "too-long",
          name: "Race Lebih Panjang",
          date: "2027-01-24",
          distanceM: 21_097,
          priority: "tune_up",
          surface: "road",
        },
      ],
    };
    expect(
      validateOnboardingDates(longerThanMainPayload, "2026-12-09"),
    ).toContain("harus lebih pendek dari Lomba Utama");

    const clash6DaysPayload: OnboardingPayload = {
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
          date: "2027-01-30",
          distanceM: 5_000,
          priority: "fun_run",
          surface: "road",
        },
      ],
    };
    expect(validateOnboardingDates(clash6DaysPayload, "2026-12-09")).toContain(
      "minimal 7 hari",
    );

    const ok7DaysPayload: OnboardingPayload = {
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
          date: "2027-01-31",
          distanceM: 5_000,
          priority: "fun_run",
          surface: "road",
        },
      ],
    };
    expect(validateOnboardingDates(ok7DaysPayload, "2026-12-09")).toBeNull();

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

describe("FR-49b, FR-48b, FR-36, FR-51 & FR-52 Safety & Planner Rules (v0.7)", () => {
  it("rejects unrealistic ultra goal for beginner in 12 weeks while allowing intermediate trail/marathon", () => {
    const beginnerUltra = checkPlanFeasibility({
      goal: {
        distanceM: 100_000,
        raceDate: "2027-03-07",
        surface: "trail",
      },
      fitness: {
        weeklyKm4w: 15,
        longestRunM: 6_000,
        guidanceMode: "heart_rate",
      },
      availability: {
        daysAvailable: [1, 3, 5, 0],
        longRunDay: 0,
        maxMinutesByDay: { 1: 60, 3: 60, 5: 60 },
        runsPerWeek: 4,
      },
      prefs: {
        riskTolerance: "normal",
        strength: true,
        mobility: true,
      },
      startDate: "2026-12-09",
    });
    expect(beginnerUltra.feasible).toBe(false);
    expect(beginnerUltra.reason).toContain("berisiko");

    const intermediateTrail = checkPlanFeasibility(
      createBasePlanInput({
        goal: {
          distanceM: 50_000,
          raceDate: "2027-04-11",
          surface: "trail",
        },
        fitness: {
          weeklyKm4w: 38,
          longestRunM: 16_000,
          guidanceMode: "heart_rate",
        },
      }),
    );
    expect(intermediateTrail.feasible).toBe(true);
  });

  it("hides race predictions & VO2max when surface is trail or distance > 42 km and distinguishes secondary race reports", () => {
    const trailBundle = buildProgressBundle({
      weeks: [],
      sessions: [],
      logs: [],
      activities: [],
      todayIso: "2026-12-10",
      vdot: 42,
      goal: { distanceM: 50_000, surface: "trail" },
    });
    expect(trailBundle.predictions).toHaveLength(0);
    expect(trailBundle.predictionsDisabledReason).toContain("Trail");
    expect(trailBundle.estimatedVo2max.value).toBeNull();

    const reports = buildRaceReports({
      activities: [
        {
          id: "b-race-act",
          provider: "intervals_icu",
          matchedSessionId: null,
          startedAt: "2027-01-24T06:00:00Z",
          distanceM: 10_000,
          movingTimeS: 3_200,
          avgHr: 168,
          trimp: 85,
          aerobicDecouplingPct: 3.2,
          isRaceFlag: true,
        },
      ],
      sessions: [],
      preRaceVdot: 40,
      mainRaceDate: "2027-03-14",
      secondaryRaceDates: ["2027-01-24"],
    });
    expect(reports[0]?.isMainRace).toBe(false);
  });

  it("shows Evaluasi Minggu badge from Sunday 18:00 through Monday 23:59", () => {
    const baseArgs = {
      weeklyVolume: [],
      consistency: [],
      hrZoneDistribution: [],
      banister: {
        currentCtl: 20,
        currentAtl: 22,
        currentTsb: -2,
        formState: "optimal" as const,
        formLabel: "Siap Latihan",
        summary: "Stabil",
        series: [],
      },
      weeks: [],
      sessions: [],
    };
    // 2026-12-13 is Sunday; 2026-12-14 is Monday; 2026-12-15 is Tuesday
    expect(
      buildWeeklyCoachDigest({
        ...baseArgs,
        todayIso: "2026-12-13",
        nowHour: 10,
      }).showEvaluationBadge,
    ).toBe(false);
    expect(
      buildWeeklyCoachDigest({
        ...baseArgs,
        todayIso: "2026-12-13",
        nowHour: 18,
      }).showEvaluationBadge,
    ).toBe(true);
    expect(
      buildWeeklyCoachDigest({
        ...baseArgs,
        todayIso: "2026-12-14",
        nowHour: 20,
      }).showEvaluationBadge,
    ).toBe(true);
    expect(
      buildWeeklyCoachDigest({
        ...baseArgs,
        todayIso: "2026-12-15",
        nowHour: 9,
      }).showEvaluationBadge,
    ).toBe(false);
  });

  it("builds conservative Nutrition ranges, triggers Altitude Adaptation strictly on maxAltitudeM >= 2000m, and enforces Road pace sources", () => {
    // 1. High Elevation Gain (2,000 m D+) at low max altitude (300 m) -> MUST NOT trigger altitude warning
    const lowAltTrail = buildRaceDayPlan({
      distanceM: 50_000,
      plannedDurationS: 25_200,
      surface: "trail",
      elevationGainM: 2_000,
      maxAltitudeM: 300,
      targetHr: { zoneNumber: 3, minBpm: 155, maxBpm: 170 },
    });
    expect(lowAltTrail.segments).toHaveLength(3);
    expect(lowAltTrail.segments.every((s) => !s.guidance.includes("/km"))).toBe(
      true,
    );
    expect(lowAltTrail.nutrition.hydrationRangeMlPerHourLabel).toContain("–");
    expect(lowAltTrail.nutrition.carbsRangeGramsPerHourLabel).toContain("–");
    expect(lowAltTrail.nutrition.sodiumRangeMgPerHourLabel).toContain("–");
    expect(
      lowAltTrail.safetyWarnings.some((w) => w.includes("hiponatremia")),
    ).toBe(true);
    expect(
      lowAltTrail.safetyWarnings.some((w) => w.includes("tenaga kesehatan")),
    ).toBe(true);
    expect(lowAltTrail.altitudeGuidance).toBeNull();
    expect(lowAltTrail.altitudeDangerSigns).toBeNull();

    // 2. High maxAltitudeM (3,000 m) -> MUST trigger altitude guidance + descent danger signs
    const highAltTrail = buildRaceDayPlan({
      distanceM: 50_000,
      plannedDurationS: 25_200,
      surface: "trail",
      elevationGainM: 2_600,
      maxAltitudeM: 3_000,
      targetHr: { zoneNumber: 3, minBpm: 155, maxBpm: 170 },
    });
    expect(highAltTrail.altitudeGuidance).toContain("3.000");
    expect(highAltTrail.altitudeDangerSigns).toContain("turun");
    expect(highAltTrail.altitudeDangerSigns).toContain("bantuan medis");
    expect(highAltTrail.disclaimer).toContain("non-medis");

    // 3. Road <= 42 km with explicit target time -> includes pace guidance labeled not a guarantee
    const roadWithTarget = buildRaceDayPlan({
      distanceM: 21_097,
      plannedDurationS: 6_600,
      surface: "road",
      targetTimeS: 6_600,
      targetHr: { zoneNumber: 4, minBpm: 170, maxBpm: 185 },
    });
    expect(roadWithTarget.paceSourceLabel).toContain(
      "target latihan, bukan jaminan waktu finis",
    );
    expect(
      roadWithTarget.segments.some((s) => s.guidance.includes("/km")),
    ).toBe(true);

    // 4. Road without targetTime or prediction -> strictly HR & Skala Usaha (no fabricated pace)
    const roadNoRef = buildRaceDayPlan({
      distanceM: 21_097,
      plannedDurationS: 6_600,
      surface: "road",
      targetTimeS: null,
      predictedExpectedS: null,
    });
    expect(roadNoRef.paceSourceLabel).toBeNull();
    expect(roadNoRef.segments.every((s) => !s.guidance.includes("/km"))).toBe(
      true,
    );
  });

  it("curated Indonesian domicile city catalog covers WIB/WITA/WIT and resolves weather location safely", () => {
    expect(INDONESIA_CITIES.length).toBeGreaterThanOrEqual(25);
    const keys = new Set(INDONESIA_CITIES.map((c) => c.key));
    expect(keys.size).toBe(INDONESIA_CITIES.length);

    for (const city of INDONESIA_CITIES) {
      expect(city.lat).toBeGreaterThan(-12);
      expect(city.lat).toBeLessThan(7);
      expect(city.lon).toBeGreaterThan(94);
      expect(city.lon).toBeLessThan(142);
    }

    expect(findIndonesianCityByKey("bandung")?.timezone).toBe("Asia/Jakarta");
    expect(findIndonesianCityByKey("unknown-city")).toBeUndefined();

    const bandungLoc = resolveWeatherCityLocation({
      cityKey: "bandung",
      timezone: "Asia/Jakarta",
    });
    expect(bandungLoc.label).toBe("Bandung · WIB");
    expect(bandungLoc.timezone).toBe("Asia/Jakarta");
    expect(bandungLoc.suffix).toBe("WIB");

    // City key takes precedence and auto-aligns timezone to WITA
    const denpasarLoc = resolveWeatherCityLocation({
      cityKey: "denpasar",
      timezone: "Asia/Jakarta",
    });
    expect(denpasarLoc.label).toBe("Denpasar (Bali) · WITA");
    expect(denpasarLoc.timezone).toBe("Asia/Makassar");
    expect(denpasarLoc.suffix).toBe("WITA");

    // Null or invalid cityKey safely falls back to timezone center
    const fallbackWita = resolveWeatherCityLocation({
      cityKey: null,
      timezone: "Asia/Makassar",
    });
    expect(fallbackWita.label).toBe("Makassar & WITA");
    expect(fallbackWita.timezone).toBe("Asia/Makassar");

    const fallbackInvalid = resolveWeatherCityLocation({
      cityKey: "kota-tidak-ada",
      timezone: "Asia/Jayapura",
    });
    expect(fallbackInvalid.label).toBe("Jayapura & WIT");
    expect(fallbackInvalid.timezone).toBe("Asia/Jayapura");
  });

  it("archiveActivePlanAndGoal archives active plans and goals cleanly without deleting activities", async () => {
    const updates: Array<{
      table: string;
      payload: unknown;
      filters: Array<[string, string]>;
    }> = [];

    const mockSupabase = {
      from(table: string) {
        return {
          update(payload: unknown) {
            const filters: Array<[string, string]> = [];
            const chain = {
              eq(col: string, val: string) {
                filters.push([col, val]);
                if (filters.length === 2) {
                  updates.push({ table, payload, filters });
                  return Promise.resolve({ error: null });
                }
                return chain;
              },
            };
            return chain;
          },
        };
      },
    };

    await archiveActivePlanAndGoal(
      mockSupabase as unknown as Parameters<typeof archiveActivePlanAndGoal>[0],
      "user-123",
    );

    expect(updates).toHaveLength(2);
    expect(updates[0]).toEqual({
      table: "plans",
      payload: { status: "archived" },
      filters: [
        ["user_id", "user-123"],
        ["status", "active"],
      ],
    });
    expect(updates[1]).toEqual({
      table: "goals",
      payload: { status: "archived" },
      filters: [
        ["user_id", "user-123"],
        ["status", "active"],
      ],
    });
  });
});
