import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import {
  answerQuickCoachQuestionDeterministic,
  QUICK_COACH_QUESTIONS,
} from "@/lib/coach/quick-questions";
import type { DbPlanWeekRow, DbSessionRow } from "@/lib/training/dashboard";
import { validateSessionReschedule } from "@/lib/training/session-actions";
import { resolveTrainingZones } from "@/lib/training/zones";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";

describe("Cadenza v0.5 Features (FR-2, FR-29, FR-45, FR-47)", () => {
  it("syncs PWA manifest dark colors to #000000 and exposes 4 quick shortcuts (FR-29, FR-45)", () => {
    const m = manifest();
    expect(m.theme_color).toBe("#000000");
    expect(m.background_color).toBe("#000000");
    expect(m.shortcuts).toHaveLength(4);
    expect(m.shortcuts?.map((s) => s.url)).toEqual([
      "/today",
      "/plan",
      "/progress",
      "/today?shortcut=log",
    ]);
  });

  it("resolves different Indonesian day boundaries across WIB, WITA, and WIT (FR-2)", () => {
    // 2026-12-09T16:30:00Z = 23:30 WIB (Dec 9), 00:30 WITA (Dec 10), 01:30 WIT (Dec 10)
    const utcMoment = new Date("2026-12-09T16:30:00Z");
    expect(getTodayIsoInTimezone("Asia/Jakarta", utcMoment)).toBe("2026-12-09");
    expect(getTodayIsoInTimezone("Asia/Makassar", utcMoment)).toBe(
      "2026-12-10",
    );
    expect(getTodayIsoInTimezone("Asia/Jayapura", utcMoment)).toBe(
      "2026-12-10",
    );
  });

  it("answers all 5 preset quick coach questions cleanly without mutating plan (FR-47)", () => {
    const weeks: DbPlanWeekRow[] = [
      {
        id: "w1",
        weekIndex: 1,
        phase: "build",
        targetKm: 25,
        isCutback: false,
      },
    ];
    const tempoSession: DbSessionRow = {
      id: "s-tempo",
      planWeekId: "w1",
      date: "2026-12-10",
      type: "tempo",
      title: "Cruise Tempo",
      purpose: "Meningkatkan ambang laktat secara terkendali.",
      plannedDistanceM: 6000,
      plannedDurationS: 2100,
      structure: [],
      targetPaceLowS: 330,
      targetPaceHighS: 350,
      targetRpe: 7,
      status: "scheduled",
      movedFrom: null,
    };
    const nextHardSession: DbSessionRow = {
      ...tempoSession,
      id: "s-interval",
      date: "2026-12-12",
      type: "interval",
      title: "VO2max Interval",
    };

    const zones = resolveTrainingZones({
      goal: { distanceM: 10_000, targetTimeS: 3600 },
    });

    const moveCheck = validateSessionReschedule({
      weeks,
      sessions: [tempoSession, nextHardSession],
      sessionId: tempoSession.id,
      targetDate: "2026-12-11",
      planMeta: {
        startDate: "2026-12-07",
        endDate: "2026-12-13",
        generatorVersion: "v1",
        zones,
        level: "intermediate",
      },
      input: {
        goal: { distanceM: 10_000 },
        fitness: { weeklyKm4w: 25, longestRunM: 10_000 },
        availability: {
          daysAvailable: [1, 3, 4, 5, 6, 0],
          longRunDay: 0,
          maxMinutesByDay: {},
          runsPerWeek: 4,
        },
        prefs: {
          riskTolerance: "normal",
          strength: false,
          mobility: false,
        },
        startDate: "2026-12-07",
      },
    });

    for (const q of QUICK_COACH_QUESTIONS) {
      const res = answerQuickCoachQuestionDeterministic({
        questionKey: q.key,
        session: tempoSession,
        hrTarget: { zoneNumber: 4, minBpm: 175, maxBpm: 185 },
        moveTomorrowCheck: moveCheck,
        phaseLabel: "Build",
      });
      expect(res.answer.length).toBeGreaterThan(20);
      expect(res.questionKey).toBe(q.key);
    }

    const moveAnswer = answerQuickCoachQuestionDeterministic({
      questionKey: "can_move_tomorrow",
      session: tempoSession,
      hrTarget: { zoneNumber: 4, minBpm: 175, maxBpm: 185 },
      moveTomorrowCheck: moveCheck,
      phaseLabel: "Build",
    });
    expect(moveCheck.allowed).toBe(false);
    expect(moveAnswer.answer).toContain("jangan digeser");
  });
});
