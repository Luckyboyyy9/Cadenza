import { describe, expect, it } from "vitest";
import { generatePlan } from "@/lib/training";
import type { DbPlanWeekRow, DbSessionRow } from "@/lib/training/dashboard";
import {
  manualLogSchema,
  validateSessionReschedule,
  validateSessionSwap,
} from "@/lib/training/session-actions";
import type { PlanInput } from "@/types/training";

const input: PlanInput = {
  goal: { distanceM: 10_000 },
  fitness: { weeklyKm4w: 28, longestRunM: 10_000 },
  availability: {
    daysAvailable: [1, 2, 3, 5, 0], // Mon, Tue, Wed, Fri, Sun (Thu=4 & Sat=6 rest)
    longRunDay: 0,
    maxMinutesByDay: { 1: 60, 2: 60, 3: 60, 5: 60 },
    runsPerWeek: 4,
  },
  prefs: { riskTolerance: "normal", strength: false, mobility: false },
  startDate: "2026-12-07",
  blockWeeks: 8,
};

const generated = generatePlan(input);
const weeks: DbPlanWeekRow[] = generated.weeks.map((w) => ({
  id: `week-${w.weekIndex}`,
  weekIndex: w.weekIndex,
  phase: w.phase,
  targetKm: w.targetKm,
  isCutback: w.isCutback,
}));

const sessions: DbSessionRow[] = generated.weeks.flatMap((w) =>
  w.sessions.map((s) => ({
    id: s.id,
    planWeekId: `week-${w.weekIndex}`,
    date: s.date,
    type: s.type,
    title: s.title,
    purpose: s.purpose,
    plannedDistanceM: s.plannedDistanceM,
    plannedDurationS: s.plannedDurationS,
    structure: s.structure,
    targetPaceLowS: s.targetPaceLowS,
    targetPaceHighS: s.targetPaceHighS,
    targetRpe: s.targetRpe,
    status: s.status,
    movedFrom: s.movedFrom,
  })),
);

const planMeta = {
  startDate: generated.startDate,
  endDate: generated.endDate,
  generatorVersion: generated.generatorVersion,
  zones: generated.zones,
  level: generated.level,
};

describe("session-actions validation", () => {
  it("validates manualLogSchema bounds properly", () => {
    expect(
      manualLogSchema.safeParse({
        actualDistanceKm: 6.5,
        actualDurationMin: 40,
        rpe: 5,
        feeling: "good",
        notes: "Lancar",
      }).success,
    ).toBe(true);

    expect(
      manualLogSchema.safeParse({
        actualDistanceKm: -1,
        actualDurationMin: 40,
        rpe: 12,
        feeling: "good",
      }).success,
    ).toBe(false);
  });

  it("allows moving an easy run onto a rest day while blocking hard runs onto a rest day", () => {
    const firstEasy = sessions.find((s) => s.type === "easy")!;
    const firstHard = sessions.find(
      (s) =>
        s.type === "tempo" || s.type === "interval" || s.type === "long_run",
    )!;
    // Thursday (2026-12-10, day 4) is a rest day in week 1
    const easyRes = validateSessionReschedule({
      weeks,
      sessions,
      sessionId: firstEasy.id,
      targetDate: "2026-12-10",
      planMeta,
      input,
    });
    expect(easyRes.allowed).toBe(true);

    const hardRes = validateSessionReschedule({
      weeks,
      sessions,
      sessionId: firstHard.id,
      targetDate: "2026-12-10",
      planMeta,
      input,
    });
    expect(hardRes.allowed).toBe(false);
  });

  it("allows moving an easy session to another valid available day in week 1", () => {
    // Pick an available day in week 1 not occupied by a hard session or easy session (Wed 2026-12-09)
    const occupied = new Set(sessions.map((s) => s.date));
    const candidateDate = ["2026-12-08", "2026-12-09", "2026-12-11"].find(
      (d) => !occupied.has(d),
    );
    const easyW1 = sessions.find(
      (s) => s.planWeekId === "week-1" && s.type === "easy",
    )!;
    expect(candidateDate).toBeTruthy();

    const result = validateSessionReschedule({
      weeks,
      sessions,
      sessionId: easyW1.id,
      targetDate: candidateDate!,
      planMeta,
      input,
    });
    expect(result.allowed).toBe(true);
  });

  it("allows safe swap between compatible sessions, enforces weekday duration cap, and blocks hard-adjacent swaps", () => {
    const easyListW1 = sessions.filter(
      (s) => s.planWeekId === "week-1" && s.type === "easy",
    );
    const longW1 = sessions.find(
      (s) => s.planWeekId === "week-1" && s.type === "long_run",
    )!;

    expect(easyListW1.length).toBeGreaterThanOrEqual(2);

    const safeSwap = validateSessionSwap({
      weeks,
      sessions,
      sessionAId: easyListW1[0].id,
      sessionBId: easyListW1[1].id,
      planMeta,
      input,
    });
    expect(safeSwap).toEqual({ allowed: true });

    if ((longW1.plannedDurationS ?? 0) > 3660) {
      const durationViolationSwap = validateSessionSwap({
        weeks,
        sessions,
        sessionAId: easyListW1[0].id,
        sessionBId: longW1.id,
        planMeta,
        input,
      });
      expect(durationViolationSwap.allowed).toBe(false);
    }

    // Construct an adjacent hard-day violation check using week 4 where tempo & interval exist
    const hardW4 = sessions.find(
      (s) =>
        s.planWeekId === "week-4" &&
        (s.type === "tempo" ||
          s.type === "interval" ||
          s.type === "hill_strides"),
    );
    const otherHard = sessions.find(
      (s) =>
        s.planWeekId === "week-5" &&
        (s.type === "tempo" ||
          s.type === "interval" ||
          s.type === "hill_strides"),
    );
    if (hardW4 && otherHard) {
      // Moving otherHard onto adjacent day next to hardW4 fails consecutive hard rule
      const dayAfterHard = sessions.find(
        (s) =>
          s.planWeekId === "week-4" &&
          Math.abs(
            new Date(`${s.date}T00:00:00Z`).getTime() -
              new Date(`${hardW4.date}T00:00:00Z`).getTime(),
          ) === 86_400_000,
      );
      if (dayAfterHard && dayAfterHard.id !== hardW4.id) {
        const unsafe = validateSessionSwap({
          weeks,
          sessions,
          sessionAId: otherHard.id,
          sessionBId: dayAfterHard.id,
          planMeta,
          input,
        });
        expect(unsafe.allowed).toBe(false);
      }
    }
  });
});
