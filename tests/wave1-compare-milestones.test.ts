import { describe, expect, it } from "vitest";
import type { DbSessionRow } from "@/lib/training/dashboard";
import {
  buildComparableWorkoutCandidates,
  compareTwoWorkouts,
  suggestComparablePartners,
} from "@/lib/training/comparison";
import { buildPersonalMilestonesTimeline } from "@/lib/training/milestones";
import {
  computePersonalRecords,
  type RaceActivityWithRaw,
} from "@/lib/training/progress-v5";

function makeSession(overrides: Partial<DbSessionRow> = {}): DbSessionRow {
  return {
    id: "sess-1",
    planWeekId: "week-1",
    date: "2026-12-01",
    type: "easy",
    title: "Lari Santai",
    purpose: null,
    plannedDistanceM: 6000,
    plannedDurationS: 2400,
    structure: [],
    targetPaceLowS: 390,
    targetPaceHighS: 440,
    targetRpe: 4,
    status: "completed",
    movedFrom: null,
    coachNote: null,
    tips: [],
    ...overrides,
  };
}

function makeActivity(
  overrides: Partial<RaceActivityWithRaw> = {},
): RaceActivityWithRaw {
  return {
    id: "act-1",
    provider: "intervals_icu",
    matchedSessionId: null,
    startedAt: "2026-12-01T00:00:00Z", // 07:00 WIB
    distanceM: 6000,
    movingTimeS: 2400,
    avgHr: 150,
    elevationM: 25,
    trimp: 50,
    aerobicDecouplingPct: 2.1,
    telemetrySummary: null,
    isRaceFlag: false,
    raceName: null,
    surface: null,
    notes: null,
    ...overrides,
  };
}

describe("FR-61 · Workout Performance Comparison", () => {
  it("flags different workout categories instead of calling them equivalent by distance alone", () => {
    const sessions = [
      makeSession({ id: "s-easy", type: "easy", title: "Lari Santai 6K" }),
      makeSession({
        id: "s-interval",
        type: "interval",
        title: "Interval 6K",
        date: "2026-12-10",
      }),
    ];
    const activities = [
      makeActivity({
        id: "a-easy",
        matchedSessionId: "s-easy",
        startedAt: "2026-12-01T00:00:00Z",
        distanceM: 6000,
        movingTimeS: 2520, // 7:00/km
        avgHr: 148,
      }),
      makeActivity({
        id: "a-interval",
        matchedSessionId: "s-interval",
        startedAt: "2026-12-10T00:00:00Z",
        distanceM: 6000,
        movingTimeS: 1920, // 5:20/km
        avgHr: 178,
      }),
    ];

    const candidates = buildComparableWorkoutCandidates({
      activities,
      sessions,
      logs: [],
      timezone: "Asia/Jakarta",
    });

    expect(candidates).toHaveLength(2);
    const result = compareTwoWorkouts({
      sessionA: candidates[1]!, // older easy
      sessionB: candidates[0]!, // newer interval
      allCandidates: candidates,
    });

    expect(result.comparabilityLevel).toBe("different_category");
    expect(result.comparabilityWarning).toContain("Kategori berbeda");
    expect(result.efficiencyDeltaPct).toBeNull();
  });

  it("compares two comparable sessions, excludes anomalous HR, and aligns km splits", () => {
    const sessions = [
      makeSession({ id: "s-1", type: "tempo", title: "Tempo Cruise" }),
      makeSession({
        id: "s-2",
        type: "tempo",
        title: "Tempo Cruise",
        date: "2026-12-15",
      }),
    ];

    const activities = [
      makeActivity({
        id: "a-1",
        provider: "manual",
        matchedSessionId: "s-1",
        startedAt: "2026-12-01T00:00:00Z",
        distanceM: 8000,
        movingTimeS: 2880, // 6:00/km
        avgHr: 250, // anomalous optical lock -> sanitized to null
        telemetrySummary: {
          firstHalfPaceSecPerKm: 365,
          secondHalfPaceSecPerKm: 355,
          fiveKmSplits: [],
          bestEfforts: {},
          hasImpossiblePaceSpike: false,
          avgCadenceSpm: 168,
          kmSplits: [
            {
              kmLabel: "Km 1",
              distanceM: 1000,
              durationS: 365,
              paceSecPerKm: 365,
              avgHr: 160,
              maxHr: 165,
              avgCadenceSpm: 167,
              elevGainM: 4,
            },
          ],
        },
      }),
      makeActivity({
        id: "a-2",
        provider: "intervals_icu",
        matchedSessionId: "s-2",
        startedAt: "2026-12-15T00:00:00Z",
        distanceM: 8000,
        movingTimeS: 2720, // 5:40/km (20s/km faster)
        avgHr: 170,
        telemetrySummary: {
          firstHalfPaceSecPerKm: 342,
          secondHalfPaceSecPerKm: 338,
          fiveKmSplits: [],
          bestEfforts: {},
          hasImpossiblePaceSpike: false,
          avgCadenceSpm: 174,
          maxHr: 184,
          kmSplits: [
            {
              kmLabel: "Km 1",
              distanceM: 1000,
              durationS: 342,
              paceSecPerKm: 342,
              avgHr: 162,
              maxHr: 168,
              avgCadenceSpm: 174,
              elevGainM: 3,
            },
          ],
        },
      }),
    ];

    const candidates = buildComparableWorkoutCandidates({
      activities,
      sessions,
      logs: [
        { sessionId: "s-1", rpe: 8, feeling: "tired" },
        { sessionId: "s-2", rpe: 7, feeling: "good" },
      ],
      timezone: "Asia/Jakarta",
    });

    const older = candidates.find((c) => c.activityId === "a-1")!;
    const newer = candidates.find((c) => c.activityId === "a-2")!;
    expect(older.hasAnomalousHr).toBe(true);
    expect(older.avgHr).toBeNull();
    expect(older.sourceKind).toBe("manual");
    expect(newer.sourceKind).toBe("watch");

    const comparison = compareTwoWorkouts({
      sessionA: older,
      sessionB: newer,
      allCandidates: candidates,
    });

    expect(comparison.comparabilityLevel).toBe("high");
    expect(comparison.deltaPaceSecPerKm).toBe(-20);
    expect(comparison.deltaAvgHr).toBeNull();
    expect(comparison.hrExclusionNote).toContain("anomali sensor");
    expect(comparison.deltaCadenceSpm).toBe(6);
    expect(comparison.deltaRpe).toBe(-1);
    expect(comparison.splitRows).toHaveLength(1);
    expect(comparison.splitRows[0]?.deltaPaceSec).toBe(-23);
    expect(comparison.progressionPoints).toHaveLength(2);
    expect(comparison.conclusionText).toContain("Catat Manual");
  });

  it("ranks same-category partners before mismatched types in suggestions", () => {
    const sessions = [
      makeSession({ id: "s1", type: "easy", date: "2026-12-01" }),
      makeSession({ id: "s2", type: "interval", date: "2026-12-05" }),
      makeSession({ id: "s3", type: "easy", date: "2026-12-09" }),
    ];
    const activities = [
      makeActivity({ id: "a1", matchedSessionId: "s1", distanceM: 6000 }),
      makeActivity({ id: "a2", matchedSessionId: "s2", distanceM: 6000 }),
      makeActivity({ id: "a3", matchedSessionId: "s3", distanceM: 5800 }),
    ];

    const candidates = buildComparableWorkoutCandidates({
      activities,
      sessions,
      logs: [],
    });
    const partners = suggestComparablePartners("a1", candidates);
    expect(partners[0]?.activityId).toBe("a3");
    expect(partners[0]?.comparabilityLevel).toBe("high");
  });
});

describe("FR-65 · Personal Running Milestones", () => {
  it("detects milestones chronologically, deduplicates duplicate provider imports, and reuses FR-44 PBs", () => {
    const activities: RaceActivityWithRaw[] = [
      makeActivity({
        id: "act-first",
        provider: "manual",
        startedAt: "2026-10-01T00:00:00Z",
        distanceM: 5100,
        movingTimeS: 1900,
      }),
      // Duplicate watch import on same date & similar distance should deduplicate -> watch wins
      makeActivity({
        id: "act-first-watch",
        provider: "intervals_icu",
        startedAt: "2026-10-01T00:05:00Z",
        distanceM: 5120,
        movingTimeS: 1890,
      }),
      makeActivity({
        id: "act-10k",
        provider: "intervals_icu",
        startedAt: "2026-11-15T00:00:00Z",
        distanceM: 10200,
        movingTimeS: 3600,
      }),
      makeActivity({
        id: "act-trail",
        provider: "intervals_icu",
        startedAt: "2026-12-05T00:00:00Z",
        distanceM: 15000,
        movingTimeS: 6800,
        surface: "trail",
      }),
      // Impossible GPS spike should be ignored
      makeActivity({
        id: "act-gps-spike",
        provider: "intervals_icu",
        startedAt: "2026-12-08T00:00:00Z",
        distanceM: 50000,
        movingTimeS: 1800,
        telemetrySummary: {
          firstHalfPaceSecPerKm: 36,
          secondHalfPaceSecPerKm: 36,
          fiveKmSplits: [],
          bestEfforts: {},
          hasImpossiblePaceSpike: true,
        },
      }),
    ];

    const personalRecords = computePersonalRecords({
      activities,
      timezone: "Asia/Jakarta",
    });

    const timeline = buildPersonalMilestonesTimeline({
      activities,
      sessions: [],
      raceReports: [],
      personalRecords,
      overrides: [
        {
          id: "ov-1",
          milestoneKey: "auto:first_trail",
          category: "first_trail",
          title: "Finis Tahura Trail Pertama",
          description: "Sangat menanjak tapi tuntas",
          achievedDate: "2026-12-05",
          sourceActivityId: "act-trail",
          sourceType: "watch",
          isHidden: true,
        },
        {
          id: "ov-2",
          milestoneKey: "custom:comeback",
          category: "custom",
          title: "Lari Pagi Konsisten 4 Minggu",
          description: "Tanpa cedera",
          achievedDate: "2026-12-12",
          sourceActivityId: null,
          sourceType: "manual",
          isHidden: false,
        },
      ],
      timezone: "Asia/Jakarta",
    });

    // Duplicate watch+manual on Oct 1 should produce only 1 "first_5k" linked to the watch activity
    const first5k = timeline.visible.find(
      (m) => m.milestoneKey === "auto:first_5k",
    );
    expect(first5k?.sourceActivityId).toBe("act-first-watch");
    expect(first5k?.sourceLabel).toBe("Dari Jam Tangan");

    // GPS spike of 50km in 30m must NOT win longest_run -> 15km trail run wins
    const longest = timeline.visible.find(
      (m) => m.milestoneKey === "auto:longest_run",
    );
    expect(longest?.sourceActivityId).toBe("act-trail");

    // Custom manual entry visible & distinguished
    const custom = timeline.visible.find(
      (m) => m.milestoneKey === "custom:comeback",
    );
    expect(custom?.isManual).toBe(true);
    expect(custom?.sourceLabel).toBe("Catat Manual");

    // Hidden override moved to hidden bucket without deleting underlying data
    expect(timeline.hidden.map((m) => m.milestoneKey)).toEqual([
      "auto:first_trail",
    ]);
  });
});
