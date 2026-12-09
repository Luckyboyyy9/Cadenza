import { describe, it, expect } from "vitest";
import type { ActualActivityLog, PlanInput } from "@/types/training";
import { generatePlan } from "@/lib/training/generate";
import { adaptPlan, calculateSrpe, calculateTrimp } from "@/lib/training/adapt";
import { addDaysIso } from "@/lib/training/date";

function createTestPlanAndInput() {
  const startDate = "2026-06-01"; // Monday
  const raceDate = addDaysIso(startDate, 10 * 7 - 1); // 10-week 10K plan
  const input: PlanInput = {
    goal: { distanceM: 10_000, raceDate },
    fitness: {
      weeklyKm4w: 28,
      longestRunM: 10_000,
      recentRace: { distanceM: 10_000, timeS: 3000 },
    },
    availability: {
      daysAvailable: [1, 3, 5, 6, 0],
      longRunDay: 0,
      maxMinutesByDay: { 1: 60, 3: 60, 5: 60, 6: 90, 0: 120 },
      runsPerWeek: 4,
    },
    prefs: { riskTolerance: "normal", strength: true, mobility: true },
    startDate,
  };
  return { input, plan: generatePlan(input) };
}

describe("Prompt 1.4 — adaptPlan() & Smartwatch Load Metrics", () => {
  it("calculates sRPE and Banister TRIMP accurately", () => {
    expect(calculateSrpe(3600, 6)).toBe(360);
    const trimp = calculateTrimp({
      durationS: 3600,
      avgHr: 155,
      hrRest: 55,
      hrMax: 190,
    });
    expect(trimp).not.toBeNull();
    expect(trimp!).toBeGreaterThan(80);
    expect(trimp!).toBeLessThan(200);
  });

  it("handles a missed non-long-run session without doubling up and stays valid", () => {
    const { input, plan } = createTestPlanAndInput();
    const week1 = plan.weeks[0];
    const runSessions = week1.sessions.filter((s) => s.plannedDistanceM > 0);
    const missed = runSessions[0];
    const completedLogs: ActualActivityLog[] = runSessions
      .slice(1)
      .map((s) => ({
        sessionId: s.id,
        date: s.date,
        actualDistanceM: s.plannedDistanceM,
        actualDurationS: s.plannedDurationS,
        rpe: s.targetRpe ?? 4,
        feeling: "good",
        source: "manual",
      }));

    const result = adaptPlan({
      plan,
      input,
      currentWeekIndex: 1,
      evaluationDateIso: addDaysIso(week1.startDate, 6),
      logs: completedLogs,
      missedSessionIds: [missed.id],
    });

    const updatedMissed = result.updatedPlan.weeks[0].sessions.find(
      (s) => s.id === missed.id,
    );
    expect(updatedMissed?.status).toBe("skipped");
    expect(result.validation.violations).toEqual([]);
    expect(result.validation.valid).toBe(true);
    expect(result.reason.length).toBeGreaterThan(10);
  });

  it("downgrades next hard session to Easy after 2+ consecutive high-RPE sessions", () => {
    const { input, plan } = createTestPlanAndInput();
    const week1 = plan.weeks[0];
    const runSessions = week1.sessions.filter((s) => s.plannedDistanceM > 0);

    const highRpeLogs: ActualActivityLog[] = runSessions.map((s) => ({
      sessionId: s.id,
      date: s.date,
      actualDistanceM: s.plannedDistanceM,
      actualDurationS: s.plannedDurationS,
      rpe: Math.min(10, (s.targetRpe ?? 4) + 3), // Consistently +3 RPE harder than expected
      feeling: "tired",
      source: "manual",
    }));

    const result = adaptPlan({
      plan,
      input,
      currentWeekIndex: 1,
      evaluationDateIso: addDaysIso(week1.startDate, 6),
      logs: highRpeLogs,
    });

    expect(result.changed).toBe(true);
    expect(result.actions).toContain("downgrade_hard_to_easy");
    expect(result.after.hardSessionCount).toBeLessThan(
      result.before.hardSessionCount,
    );
    expect(result.validation.violations).toEqual([]);
  });

  it("reduces volume by 25% and removes hard sessions after >= 2 weeks absence", () => {
    const { input, plan } = createTestPlanAndInput();
    const week2 = plan.weeks[1];

    const result = adaptPlan({
      plan,
      input,
      currentWeekIndex: 2,
      evaluationDateIso: addDaysIso(week2.startDate, 6),
      logs: [],
      daysSinceLastActivity: 16,
    });

    expect(result.changed).toBe(true);
    expect(result.actions).toContain("rebuild_after_absence");
    expect(result.after.targetKm).toBeLessThan(result.before.targetKm);
    expect(result.after.hardSessionCount).toBe(0);
    expect(result.validation.violations).toEqual([]);
  });

  it("pauses hard sessions immediately when user reports pain", () => {
    const { input, plan } = createTestPlanAndInput();
    const week1 = plan.weeks[0];
    const firstRun = week1.sessions.find((s) => s.plannedDistanceM > 0)!;

    const result = adaptPlan({
      plan,
      input,
      currentWeekIndex: 1,
      evaluationDateIso: firstRun.date,
      logs: [
        {
          sessionId: firstRun.id,
          date: firstRun.date,
          actualDistanceM: firstRun.plannedDistanceM,
          actualDurationS: firstRun.plannedDurationS,
          rpe: 6,
          feeling: "pain",
          source: "manual",
        },
      ],
    });

    expect(result.actions).toContain("pause_for_pain");
    expect(result.after.hardSessionCount).toBe(0);
    expect(result.reason).toContain("tenaga kesehatan");
    expect(result.validation.violations).toEqual([]);
  });

  it("triggers aerobic fatigue downgrade when smartwatch Pa:Hr decoupling exceeds 8%", () => {
    const { input, plan } = createTestPlanAndInput();
    const week1 = plan.weeks[0];
    const runSessions = week1.sessions.filter((s) => s.plannedDistanceM > 0);

    const logs: ActualActivityLog[] = runSessions.map((s, idx) => ({
      sessionId: s.id,
      date: s.date,
      actualDistanceM: s.plannedDistanceM,
      actualDurationS: s.plannedDurationS,
      rpe: s.targetRpe ?? 4,
      feeling: "okay",
      avgHr: 158,
      hrRest: 54,
      hrMax: 192,
      aerobicDecouplingPct: idx === runSessions.length - 1 ? 10.4 : 3.2,
      source: "file_import",
    }));

    const result = adaptPlan({
      plan,
      input,
      currentWeekIndex: 1,
      evaluationDateIso: addDaysIso(week1.startDate, 6),
      logs,
    });

    expect(result.metrics.maxDecouplingPct).toBe(10.4);
    expect(result.metrics.totalTrimp).not.toBeNull();
    expect(result.actions).toContain("downgrade_hard_to_easy");
    expect(result.validation.violations).toEqual([]);
  });

  it("recalibrates training zones on a faster new race result", () => {
    const { input, plan } = createTestPlanAndInput();
    const week2 = plan.weeks[1];
    const initialVdot = plan.zones.vdot!;

    const result = adaptPlan({
      plan,
      input,
      currentWeekIndex: 2,
      evaluationDateIso: addDaysIso(week2.startDate, 6),
      logs: [
        {
          date: addDaysIso(week2.startDate, 5),
          actualDistanceM: 5_000,
          actualDurationS: 1320, // 22:00 5K -> VDOT ~44.6 (faster than 50:00 10K VDOT 40)
          rpe: 9,
          feeling: "great",
          isRaceResult: true,
          source: "strava",
        },
      ],
    });

    expect(result.actions).toContain("recalibrate_zones");
    expect(result.after.vdot!).toBeGreaterThan(initialVdot);
    expect(result.validation.violations).toEqual([]);
  });
});
