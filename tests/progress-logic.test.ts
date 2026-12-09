import { describe, expect, it } from "vitest";
import type {
  DbPlanWeekRow,
  DbSessionLogSummary,
  DbSessionRow,
} from "@/lib/training/dashboard";
import {
  buildProgressBundle,
  buildSessionAutoReview,
  buildWeeklyCoachDigest,
  computeConsistencyMatrix,
  computeEasyPaceHrTrend,
  computeWeeklyVolumeSeries,
  type ProgressActivityInput,
} from "@/lib/training/progress";
import { buildPlanIcsCalendar } from "@/lib/training/ics";

const weeks: DbPlanWeekRow[] = [
  { id: "w1", weekIndex: 1, phase: "base", targetKm: 20, isCutback: false },
  { id: "w2", weekIndex: 2, phase: "base", targetKm: 22, isCutback: false },
  { id: "w3", weekIndex: 3, phase: "build", targetKm: 24, isCutback: false },
];

const sessions: DbSessionRow[] = [
  {
    id: "s1",
    planWeekId: "w1",
    date: "2026-11-24",
    type: "easy",
    title: "Easy Run 1",
    purpose: null,
    plannedDistanceM: 5000,
    plannedDurationS: 1950,
    structure: [],
    targetPaceLowS: 375,
    targetPaceHighS: 405,
    targetRpe: 3,
    status: "completed",
    movedFrom: null,
  },
  {
    id: "s2",
    planWeekId: "w2",
    date: "2026-12-01",
    type: "easy",
    title: "Easy Run 2",
    purpose: null,
    plannedDistanceM: 6000,
    plannedDurationS: 2160,
    structure: [],
    targetPaceLowS: 350,
    targetPaceHighS: 380,
    targetRpe: 3,
    status: "completed",
    movedFrom: null,
  },
  {
    id: "s3",
    planWeekId: "w3",
    date: "2026-12-09",
    type: "tempo",
    title: "Tempo Today",
    purpose: null,
    plannedDistanceM: 8000,
    plannedDurationS: 2560,
    structure: [],
    targetPaceLowS: 310,
    targetPaceHighS: 330,
    targetRpe: 7,
    status: "scheduled",
    movedFrom: null,
  },
];

const logs: DbSessionLogSummary[] = [
  {
    sessionId: "s1",
    actualDistanceM: 5000,
    actualDurationS: 1950, // 6:30/km
    rpe: 4,
    feeling: "good",
  },
  {
    sessionId: "s2",
    actualDistanceM: 6000,
    actualDurationS: 2160, // 6:00/km
    rpe: 3,
    feeling: "great",
  },
];

const activities: ProgressActivityInput[] = [
  {
    id: "a1",
    provider: "garmin",
    matchedSessionId: "s1",
    startedAt: "2026-11-24T06:00:00Z",
    distanceM: 5000,
    movingTimeS: 1950,
    avgHr: 152,
    trimp: 54,
    aerobicDecouplingPct: 4.5,
  },
  {
    id: "a2",
    provider: "garmin",
    matchedSessionId: "s2",
    startedAt: "2026-12-01T06:00:00Z",
    distanceM: 6000,
    movingTimeS: 2160,
    avgHr: 144,
    trimp: 52,
    aerobicDecouplingPct: 2.1,
  },
];

describe("Progress Analytics Engine (Prompt 6.1)", () => {
  it("computes weekly planned vs actual volume series cleanly", () => {
    const res = computeWeeklyVolumeSeries({
      weeks,
      sessions,
      logs,
      todayIso: "2026-12-09",
    });

    expect(res.series).toHaveLength(3);
    expect(res.series[0]?.actualKm).toBe(5);
    expect(res.series[1]?.actualKm).toBe(6);
    expect(res.summary).toContain("km/minggu");
  });

  it("detects improving aerobic efficiency when pace speeds up and HR drops", () => {
    const trend = computeEasyPaceHrTrend({ sessions, logs, activities });
    expect(trend.points).toHaveLength(2);
    expect(trend.points[0]?.paceSecPerKm).toBe(390);
    expect(trend.points[1]?.paceSecPerKm).toBe(360);
    expect(trend.points[0]?.avgHr).toBe(152);
    expect(trend.points[1]?.avgHr).toBe(144);
    expect(trend.summary).toContain("Lari santai makin cepat dan enteng");
  });

  it("computes consistency matrix and builds full 4-distance race predictions", () => {
    const matrix = computeConsistencyMatrix({
      weeks,
      sessions,
      todayIso: "2026-12-09",
    });
    expect(matrix.points).toHaveLength(3);
    expect(matrix.overallPct).toBe(67);

    const bundle = buildProgressBundle({
      weeks,
      sessions,
      logs,
      activities,
      todayIso: "2026-12-09",
      vdot: 42,
      weeklyKm4w: 25,
    });
    expect(bundle.predictions).toHaveLength(4);
    expect(bundle.predictions.map((p) => p.label)).toEqual([
      "5K",
      "10K",
      "Half Marathon",
      "Marathon",
    ]);
    expect(bundle.predictionSummary).toContain("bukan jaminan");
    expect(bundle.hasActivePlan).toBe(true);
  });

  it("renders synced watch analytics even before user has an active plan", () => {
    const planlessActivities: ProgressActivityInput[] = activities.map(
      (act) => ({
        ...act,
        matchedSessionId: null,
        provider: "intervals_icu",
      }),
    );

    const bundle = buildProgressBundle({
      weeks: [],
      sessions: [],
      logs: [],
      activities: planlessActivities,
      todayIso: "2026-12-09",
      vdot: null,
    });

    expect(bundle.hasActivePlan).toBe(false);
    expect(bundle.totalActivitiesSynced).toBe(2);
    expect(bundle.totalRunKm).toBe(11);
    expect(bundle.weeklyVolume).toHaveLength(8);
    expect(
      bundle.weeklyVolume.reduce((sum, w) => sum + w.actualKm, 0),
    ).toBeCloseTo(11, 1);
    expect(bundle.easyTrend).toHaveLength(2);
    expect(bundle.banister.series.length).toBeGreaterThan(0);
    expect(bundle.banister.currentCtl).toBeGreaterThan(0);
    expect(bundle.consistency).toHaveLength(8);
    expect(bundle.consistencyPctOverall).toBeGreaterThan(0);
    expect(bundle.consistencySummary).toContain("minggu terakhir");
    expect(bundle.hrZoneDistribution).toHaveLength(5);
    expect(
      bundle.hrZoneDistribution.reduce((sum, z) => sum + z.runsCount, 0),
    ).toBe(2);
    expect(bundle.estimatedVo2max.value).toBeGreaterThan(20);
    expect(bundle.weeklyDigest.achievement).toContain("Minggu ke-");
  });

  it("auto-reviews Easy Run cardiac drift, zone overrun, and exports valid RFC 5545 ICS", () => {
    const cleanReview = buildSessionAutoReview({
      sessionType: "easy",
      plannedDistanceM: 8_000,
      targetPaceLowS: 510,
      targetPaceHighS: 555,
      targetHr: { zoneNumber: 2, minBpm: 155, maxBpm: 171 },
      activity: {
        distanceM: 8_100,
        movingTimeS: 3_600,
        avgHr: 162,
        aerobicDecouplingPct: 2.3,
      },
    });
    expect(cleanReview.verdict).toBe("on_target");
    expect(cleanReview.mainQuestion).toContain("benar-benar santai");

    // Borderline 5.0% stays within <= 5% threshold
    const borderlineReview = buildSessionAutoReview({
      sessionType: "easy",
      plannedDistanceM: 8_000,
      targetPaceLowS: 510,
      targetPaceHighS: 555,
      targetHr: { zoneNumber: 2, minBpm: 155, maxBpm: 171 },
      activity: {
        distanceM: 8_000,
        movingTimeS: 3_600,
        avgHr: 167,
        aerobicDecouplingPct: 5.0,
      },
    });
    expect(borderlineReview.verdict).toBe("on_target");

    const driftReview = buildSessionAutoReview({
      sessionType: "easy",
      plannedDistanceM: 8_000,
      targetPaceLowS: 510,
      targetPaceHighS: 555,
      targetHr: { zoneNumber: 2, minBpm: 155, maxBpm: 171 },
      activity: {
        distanceM: 8_000,
        movingTimeS: 3_600,
        avgHr: 168,
        aerobicDecouplingPct: 7.4,
      },
    });
    expect(driftReview.verdict).toBe("easy_drift");
    expect(driftReview.driftNote).toContain(
      "kenaikan detak jantung di paruh akhir lari",
    );

    const overrunReview = buildSessionAutoReview({
      sessionType: "easy",
      plannedDistanceM: 8_000,
      targetPaceLowS: 510,
      targetPaceHighS: 555,
      targetHr: { zoneNumber: 2, minBpm: 155, maxBpm: 171 },
      activity: {
        distanceM: 8_000,
        movingTimeS: 3_400,
        avgHr: 181,
        aerobicDecouplingPct: 8.6,
      },
    });
    expect(overrunReview.verdict).toBe("zone_exceeded");

    const digest = buildWeeklyCoachDigest({
      todayIso: "2026-12-13", // Sunday
      weeklyVolume: [
        {
          weekIndex: 1,
          phase: "base",
          isCutback: false,
          plannedKm: 28,
          actualKm: 20,
          adherencePct: 71,
        },
      ],
      consistency: [
        {
          weekIndex: 1,
          completedCount: 3,
          totalActiveCount: 4,
          pct: 75,
          tier: "high",
        },
      ],
      hrZoneDistribution: [],
      banister: {
        series: [],
        currentCtl: 30,
        currentAtl: 28,
        currentTsb: 2,
        formState: "optimal",
        formLabel: "Siap",
        summary: "",
      },
      weeks,
      sessions,
    });
    expect(digest.isSunday).toBe(true);

    const ics = buildPlanIcsCalendar({ sessions });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("END:VCALENDAR");
  });
});
