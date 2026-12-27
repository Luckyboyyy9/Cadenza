import { describe, expect, it } from "vitest";
import { buildIntegratedCalendarData } from "@/lib/training/calendar-v2";
import type { DbPlanWeekRow, DbSessionRow } from "@/lib/training/dashboard";
import { buildRacePreparationHub } from "@/lib/training/race-prep";

function makeWeek(overrides: Partial<DbPlanWeekRow> = {}): DbPlanWeekRow {
  return {
    id: "w-1",
    weekIndex: 1,
    phase: "build",
    targetKm: 30,
    targetElevationM: null,
    isCutback: false,
    ...overrides,
  };
}

function makeSession(overrides: Partial<DbSessionRow> = {}): DbSessionRow {
  return {
    id: "s-1",
    planWeekId: "w-1",
    date: "2026-12-16",
    type: "easy",
    title: "Lari Santai",
    purpose: null,
    plannedDistanceM: 6000,
    plannedDurationS: 2400,
    structure: [],
    targetPaceLowS: 420,
    targetPaceHighS: 460,
    targetRpe: 4,
    status: "scheduled",
    movedFrom: null,
    coachNote: null,
    tips: [],
    ...overrides,
  };
}

describe("FR-62 · Smart Training Calendar Integration", () => {
  it("merges planned sessions, completed watch activities, weekly km rows, and main/secondary races cleanly", () => {
    const weeks = [
      makeWeek({ id: "w-1", weekIndex: 1, phase: "build", targetKm: 24 }),
      makeWeek({
        id: "w-2",
        weekIndex: 2,
        phase: "taper",
        targetKm: 16,
        isCutback: true,
      }),
    ];
    const sessions = [
      makeSession({
        id: "s-completed",
        planWeekId: "w-1",
        date: "2026-12-15",
        type: "easy",
        title: "Lari Santai 6K",
        plannedDistanceM: 6000,
        status: "completed",
      }),
      makeSession({
        id: "s-planned",
        planWeekId: "w-1",
        date: "2026-12-17",
        type: "tempo",
        title: "Tempo 8K",
        plannedDistanceM: 8000,
        status: "scheduled",
      }),
      makeSession({
        id: "s-race",
        planWeekId: "w-2",
        date: "2026-12-27",
        type: "race",
        title: "Jakarta Half Marathon",
        plannedDistanceM: 21097,
        status: "scheduled",
      }),
    ];

    const data = buildIntegratedCalendarData({
      monthAnchorDate: "2026-12-01",
      todayIso: "2026-12-16",
      timezone: "Asia/Jakarta",
      weeks,
      sessions,
      logs: [],
      activities: [
        // Matched watch run for Dec 15
        {
          id: "act-matched",
          provider: "intervals_icu",
          matchedSessionId: "s-completed",
          startedAt: "2026-12-15T00:00:00Z", // 07:00 WIB
          distanceM: 6200,
          movingTimeS: 2300,
          avgHr: 152,
          elevationM: 12,
        },
        // Unmatched bonus watch run on Dec 19 (Saturday rest day)
        {
          id: "act-unmatched",
          provider: "intervals_icu",
          matchedSessionId: null,
          startedAt: "2026-12-19T00:00:00Z", // 07:00 WIB
          distanceM: 5000,
          movingTimeS: 1950,
          avgHr: 145,
          elevationM: 8,
        },
      ],
      mainRaceDate: "2026-12-27",
      mainRaceTitle: "Jakarta Half Marathon",
      mainRaceDistanceM: 21097,
      secondaryRaces: [
        {
          id: "sec-1",
          name: "5K Uji Coba",
          date: "2026-12-20",
          distanceM: 5000,
          priority: "tune_up",
          surface: "road",
        },
      ],
    });

    // Weekly row containing Dec 15..Dec 20 sums matched 6.2 km + unmatched 5.0 km = 11.2 km
    const week1Row = data.weekRowSummaries.find(
      (r) => r.weekStartIso === "2026-12-14",
    );
    expect(week1Row).toBeDefined();
    expect(week1Row?.completedKm).toBe(11.2);
    expect(week1Row?.completedSessionCount).toBe(1);
    expect(week1Row?.unmatchedRunCount).toBe(1);

    // Both main race and secondary race markers appear on exact local dates
    expect(data.racesByDate.get("2026-12-27")?.[0]?.role).toBe("main");
    expect(data.racesByDate.get("2026-12-20")?.[0]?.priorityLabel).toBe(
      "Lomba Uji Coba",
    );

    // Agenda includes races, sessions, and unmatched watch activity cleanly
    const kinds = new Set(data.agendaEntries.map((e) => e.kind));
    expect(kinds.has("race")).toBe(true);
    expect(kinds.has("session")).toBe(true);
    expect(kinds.has("unmatched_activity")).toBe(true);
  });
});

describe("FR-63 · Race Countdown & Preparation Hub", () => {
  it("computes timezone-aware countdowns, descriptive readiness, taper %, persisted checklists, and post-race status", () => {
    const weeks = [
      makeWeek({ id: "w-1", weekIndex: 1, phase: "peak", targetKm: 40 }),
      makeWeek({ id: "w-2", weekIndex: 2, phase: "taper", targetKm: 24 }),
    ];
    const sessions = [
      makeSession({
        id: "s-1",
        planWeekId: "w-1",
        date: "2026-12-10",
        status: "completed",
      }),
      makeSession({
        id: "s-2",
        planWeekId: "w-1",
        date: "2026-12-14",
        status: "scheduled",
      }),
    ];

    const hub = buildRacePreparationHub({
      todayIso: "2026-12-20",
      goal: {
        id: "goal-main",
        distanceM: 21097,
        raceDate: "2026-12-27",
        targetTimeS: 7200,
        surface: "road",
        eventName: "Jakarta Half Marathon",
        elevationGainM: 80,
        maxAltitudeM: 50,
        secondaryRaces: [
          {
            id: "sec-past",
            name: "Lomba Uji Coba 10K",
            date: "2026-12-18",
            distanceM: 10000,
            priority: "tune_up",
            surface: "road",
          },
        ],
      },
      weeks,
      sessions,
      longestVerifiedRunM: 18000,
      checklists: [
        {
          raceKey: "main:goal-main",
          itemKey: "prep_0_H-7 s.d. H-4",
          completed: true,
          completedAt: "2026-12-20T01:00:00Z",
        },
      ],
    });

    expect(hub.races).toHaveLength(2);
    const main = hub.races.find((r) => r.role === "main")!;
    const pastSec = hub.races.find((r) => r.role === "secondary")!;

    expect(main.daysRemaining).toBe(7);
    expect(main.dateStatus).toBe("future");
    expect(main.taperSummary.hasTaper).toBe(true);
    expect(main.taperSummary.reductionPct).toBe(40);
    expect(main.readinessSummary.adherencePct).toBe(50);
    expect(main.readinessSummary.longestVerifiedKm).toBe(18);
    expect(main.readinessSummary.narrative).toContain("bukan jaminan");
    expect(main.checklist[0]?.completed).toBe(true);

    expect(pastSec.dateStatus).toBe("past");
    expect(pastSec.daysRemaining).toBe(-2);
  });

  it("handles missing race date cleanly and discloses missing data instead of fabricating guarantees", () => {
    const hub = buildRacePreparationHub({
      todayIso: "2026-12-20",
      goal: {
        id: "goal-block",
        distanceM: 10000,
        raceDate: null,
        targetTimeS: null,
        surface: "trail",
        eventName: null,
        elevationGainM: 1200,
        maxAltitudeM: 2400,
        secondaryRaces: [],
      },
      weeks: [makeWeek()],
      sessions: [],
      longestVerifiedRunM: null,
      checklists: [],
    });

    const entry = hub.races[0]!;
    expect(entry.dateStatus).toBe("missing");
    expect(entry.daysRemaining).toBeNull();
    expect(
      entry.readinessSummary.missingDataNotes.length,
    ).toBeGreaterThanOrEqual(2);
    expect(entry.checklist.some((i) => i.dayWindow === "Wajib Trail")).toBe(
      true,
    );
    expect(entry.racePlan.altitudeGuidance).not.toBeNull();
  });
});
