import { describe, it, expect } from "vitest";
import type {
  GeneratedPlan,
  PlanInput,
  PlannedSession,
} from "@/types/training";
import { validatePlan } from "@/lib/training/validate";
import { deriveTrainingZonesFromVdot } from "@/lib/training/zones";
import { addDaysIso, getDayOfWeekIso } from "@/lib/training/date";

function buildSafeInput(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    goal: {
      distanceM: 10_000,
      raceDate: "2026-06-21", // Sunday, end of week 6
    },
    fitness: {
      weeklyKm4w: 25,
      longestRunM: 8_500,
      recentRace: { distanceM: 10_000, timeS: 3000 },
    },
    availability: {
      daysAvailable: [1, 3, 5, 0], // Mon, Wed, Fri, Sun
      longRunDay: 0,
      maxMinutesByDay: { 1: 60, 3: 60, 5: 60, 0: 120 },
      runsPerWeek: 4,
    },
    prefs: {
      riskTolerance: "normal",
      strength: true,
      mobility: true,
    },
    startDate: "2026-05-11", // Monday
    ...overrides,
  };
}

function makeSession(
  weekIndex: number,
  date: string,
  partial: Partial<PlannedSession>,
): PlannedSession {
  const zones = deriveTrainingZonesFromVdot(40).zones;
  return {
    id: `w${weekIndex}-${date}-${partial.type ?? "easy"}`,
    weekIndex,
    date,
    dayOfWeek: getDayOfWeekIso(date),
    type: "easy",
    title: "Easy Run",
    purpose: "Fondasi aerobik",
    plannedDistanceM: 6_000,
    plannedDurationS: 2_300,
    structure: [],
    targetPaceLowS: zones.easy.fastSecPerKm,
    targetPaceHighS: zones.easy.slowSecPerKm,
    targetRpe: 3,
    isHard: false,
    status: "scheduled",
    movedFrom: null,
    ...partial,
  };
}

function buildValidPlan(input: PlanInput = buildSafeInput()): GeneratedPlan {
  const zones = deriveTrainingZonesFromVdot(40);
  const start = input.startDate; // 2026-05-11 (Mon)

  const weekConfigs = [
    {
      idx: 1,
      phase: "base" as const,
      km: 25,
      cutback: false,
      lr: 8500,
      q: 4000,
    },
    {
      idx: 2,
      phase: "base" as const,
      km: 27,
      cutback: false,
      lr: 9000,
      q: 4500,
    },
    {
      idx: 3,
      phase: "build" as const,
      km: 29,
      cutback: false,
      lr: 9500,
      q: 5000,
    },
    {
      idx: 4,
      phase: "build" as const,
      km: 22,
      cutback: true,
      lr: 7500,
      q: 3500,
    },
    {
      idx: 5,
      phase: "peak" as const,
      km: 30,
      cutback: false,
      lr: 10000,
      q: 5500,
    },
    {
      idx: 6,
      phase: "taper" as const,
      km: 18,
      cutback: false,
      lr: 6000,
      q: 3000,
    },
  ];

  const weeks = weekConfigs.map((cfg, wIdx) => {
    const mon = addDaysIso(start, wIdx * 7);
    const wed = addDaysIso(mon, 2);
    const thu = addDaysIso(mon, 3);
    const fri = addDaysIso(mon, 4);
    const sun = addDaysIso(mon, 6);
    const easyEach = Math.round((cfg.km * 1000 - cfg.lr - cfg.q) / 2);

    const sessions: PlannedSession[] = [
      makeSession(cfg.idx, mon, {
        type: "easy",
        plannedDistanceM: easyEach,
        plannedDurationS: Math.round((easyEach / 1000) * 380),
      }),
      makeSession(cfg.idx, wed, {
        type: "tempo",
        title: "Cruise Tempo",
        plannedDistanceM: cfg.q,
        plannedDurationS: Math.round((cfg.q / 1000) * 320),
        targetPaceLowS: zones.zones.threshold.fastSecPerKm,
        targetPaceHighS: zones.zones.threshold.slowSecPerKm,
        targetRpe: 7,
        isHard: true,
      }),
      makeSession(cfg.idx, thu, {
        type: "strength",
        title: "Runner Strength",
        plannedDistanceM: 0,
        plannedDurationS: 1_800,
        targetPaceLowS: null,
        targetPaceHighS: null,
        targetRpe: 5,
        isHard: false,
      }),
      makeSession(cfg.idx, fri, {
        type: "easy",
        plannedDistanceM: easyEach,
        plannedDurationS: Math.round((easyEach / 1000) * 380),
      }),
      makeSession(cfg.idx, sun, {
        type: cfg.idx === 6 ? "race" : "long_run",
        title: cfg.idx === 6 ? "Race Day 10K" : "Long Run",
        plannedDistanceM: cfg.idx === 6 ? 10_000 : cfg.lr,
        plannedDurationS: Math.round(
          ((cfg.idx === 6 ? 10_000 : cfg.lr) / 1000) * 380,
        ),
        isHard: cfg.idx === 6,
      }),
    ];

    return {
      weekIndex: cfg.idx,
      startDate: mon,
      phase: cfg.phase,
      targetKm: cfg.km,
      isCutback: cfg.cutback,
      sessions,
    };
  });

  return {
    generatorVersion: "v1",
    level: "intermediate",
    startDate: start,
    endDate: addDaysIso(start, 41),
    zones,
    warnings: [],
    weeks,
  };
}

describe("Prompt 1.2 — validatePlan() 12 Safety Rules (Pass & Fail)", () => {
  it("PASSES a baseline compliant 6-week plan across all 12 rules", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    const result = validatePlan(plan, input);
    expect(result.violations).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("RULE 01: fails when weekly volume increases above risk tolerance (>10% normal)", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    plan.weeks[1].targetKm = 32; // +28% over 25 km
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_01_WEEKLY_VOLUME_SPIKE"),
    ).toBe(true);
  });

  it("RULE 02: fails when 4 consecutive non-taper weeks have no cutback", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    plan.weeks[3].isCutback = false;
    plan.weeks[3].targetKm = 30;
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_02_CUTBACK_FREQUENCY"),
    ).toBe(true);
  });

  it("RULE 03: fails when a week has 7 consecutive running days with no rest day", () => {
    const input = buildSafeInput({
      availability: {
        daysAvailable: [0, 1, 2, 3, 4, 5, 6],
        longRunDay: 0,
        maxMinutesByDay: {},
        runsPerWeek: 7,
      },
    });
    const plan = buildValidPlan(input);
    const mon = plan.weeks[0].startDate;
    plan.weeks[0].sessions = [0, 1, 2, 3, 4, 5, 6].map((offset) =>
      makeSession(1, addDaysIso(mon, offset), { plannedDistanceM: 3500 }),
    );
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_03_MIN_REST_DAY"),
    ).toBe(true);
  });

  it("RULE 04: fails when two hard sessions are scheduled on consecutive days", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    const thu = addDaysIso(plan.weeks[0].startDate, 3);
    plan.weeks[0].sessions.push(
      makeSession(1, thu, {
        type: "interval",
        title: "VO2max Intervals",
        isHard: true,
        plannedDistanceM: 3_000,
      }),
    );
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some(
        (v) => v.ruleId === "RULE_04_CONSECUTIVE_HARD_SESSIONS",
      ),
    ).toBe(true);
  });

  it("RULE 05: fails when long run exceeds 35% of weekly volume or max duration", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    const lr = plan.weeks[0].sessions.find((s) => s.type === "long_run")!;
    lr.plannedDistanceM = 13_000; // 52% of 25 km
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_05_LONG_RUN_CAP"),
    ).toBe(true);
  });

  it("RULE 06: fails when quality volume exceeds 25% of weekly volume", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    const tempo = plan.weeks[0].sessions.find((s) => s.type === "tempo")!;
    tempo.plannedDistanceM = 9_500; // 38% of 25 km
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_06_QUALITY_VOLUME_CAP"),
    ).toBe(true);
  });

  it("RULE 07: fails when a beginner receives heavy interval before week 5", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    plan.level = "beginner";
    const w2Tempo = plan.weeks[1].sessions.find((s) => s.type === "tempo")!;
    w2Tempo.type = "interval";
    w2Tempo.targetRpe = 9;
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some(
        (v) => v.ruleId === "RULE_07_BEGINNER_EARLY_INTERVALS",
      ),
    ).toBe(true);
  });

  it("RULE 08: fails when a run falls on an unavailable day or exceeds maxMinutesByDay", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    // Tuesday (day 2) is not in daysAvailable [1,3,5,0]
    const tue = addDaysIso(plan.weeks[0].startDate, 1);
    plan.weeks[0].sessions[0] = makeSession(1, tue, {
      plannedDistanceM: 4_000,
      plannedDurationS: 5_000,
    });
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some(
        (v) => v.ruleId === "RULE_08_AVAILABILITY_AND_MAX_MINUTES",
      ),
    ).toBe(true);
  });

  it("RULE 09: fails when strength is placed H-1 before a hard session or long run", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    const sat = addDaysIso(plan.weeks[0].startDate, 5); // H-1 before Sunday Long Run
    const str = plan.weeks[0].sessions.find((s) => s.type === "strength")!;
    str.date = sat;
    str.dayOfWeek = getDayOfWeekIso(sat);
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_09_STRENGTH_PLACEMENT"),
    ).toBe(true);
  });

  it("RULE 10: fails when race week volume is higher than preceding week", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    plan.weeks[5].targetKm = 32; // > week 5 (30 km)
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_10_TAPER_INTEGRITY"),
    ).toBe(true);
  });

  it("RULE 11: fails when prescribed pace is >10% faster than physiological capacity", () => {
    const input = buildSafeInput();
    const plan = buildValidPlan(input);
    const tempo = plan.weeks[0].sessions.find((s) => s.type === "tempo")!;
    tempo.targetPaceLowS = 180; // 3:00/km for a VDOT 40 runner!
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_11_PACE_PHYSIOLOGY_BOUNDS"),
    ).toBe(true);
  });

  it("RULE 12 (BJSM 2025): fails when a single run spikes >10% over longest run in last 30 days", () => {
    const input = buildSafeInput({
      fitness: {
        weeklyKm4w: 30,
        longestRunM: 8_000,
        recentRace: { distanceM: 10_000, timeS: 3000 },
      },
    });
    const plan = buildValidPlan(input);
    const lr = plan.weeks[0].sessions.find((s) => s.type === "long_run")!;
    lr.plannedDistanceM = 10_000; // +25% over 8,000 m longest run in 30d!
    const res = validatePlan(plan, input);
    expect(res.valid).toBe(false);
    expect(
      res.violations.some((v) => v.ruleId === "RULE_12_SINGLE_SESSION_SPIKE"),
    ).toBe(true);
  });
});
