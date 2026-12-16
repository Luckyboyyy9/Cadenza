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
  computeProgressOverallVerdict,
  computeWeeklyVolumeSeries,
  type ProgressActivityInput,
} from "@/lib/training/progress";
import { buildPlanIcsCalendar } from "@/lib/training/ics";
import { extractActivityTelemetrySplits } from "@/lib/training/match";
import {
  buildRaceRecapStats,
  buildRaceReports,
  buildSimilarSessionComparison,
  buildTwelveWeekCalendarHeatmap,
  computePersonalRecords,
  listWatchRaceCandidates,
} from "@/lib/training/progress-v5";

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
    expect(driftReview.verdictBadge).toBe("Detak Jantung Naik di Akhir");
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
    expect(overrunReview.qualityVerdict).toBe("Perlu Penyesuaian");

    const qualityReview = buildSessionAutoReview({
      sessionType: "tempo",
      plannedDistanceM: 6_000,
      targetPaceLowS: 431,
      targetPaceHighS: 443,
      targetHr: { zoneNumber: 4, minBpm: 185, maxBpm: 193 },
      activity: {
        distanceM: 7_000,
        movingTimeS: 3_087,
        avgHr: 184,
        telemetry: {
          avgCadenceSpm: 171,
          maxHr: 200,
          hrZoneTimesSec: [490, 60, 340, 1600, 520],
          laps: [
            { distanceM: 1_000, paceSecPerKm: 530, avgHr: 150, type: "work" },
            { distanceM: 1_000, paceSecPerKm: 394, avgHr: 181, type: "work" },
            { distanceM: 1_000, paceSecPerKm: 379, avgHr: 190, type: "work" },
            { distanceM: 151, paceSecPerKm: 603, avgHr: 188, type: "recovery" },
            { distanceM: 997, paceSecPerKm: 385, avgHr: 193, type: "work" },
            { distanceM: 1_000, paceSecPerKm: 382, avgHr: 197, type: "work" },
          ],
        },
      },
    });
    expect(qualityReview.qualityVerdict).toBe("Baik");
    expect(qualityReview.qualitySummary).toContain("Kualitas lari kuat");
    expect(qualityReview.highlights.length).toBeGreaterThanOrEqual(3);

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

  it("applies FR-46 tropical weather context gracefully without penalizing zone in hot-humid runs", () => {
    const hotReview = buildSessionAutoReview({
      sessionType: "easy",
      plannedDistanceM: 8_000,
      targetPaceLowS: 510,
      targetPaceHighS: 555,
      targetHr: { zoneNumber: 2, minBpm: 155, maxBpm: 171 },
      weatherContext: { tempC: 31, dewPointC: 25 }, // ~165 heat index > 120
      activity: {
        distanceM: 8_000,
        movingTimeS: 3_600,
        avgHr: 176,
        aerobicDecouplingPct: 6.4,
      },
    });
    expect(hotReview.verdict).toBe("easy_drift");
    expect(hotReview.verdictBadge).toBe("Detak Jantung Naik di Akhir");
    expect(hotReview.weatherNote).toContain(
      "Kenaikan detak jantung wajar pada cuaca ini",
    );

    const coolReview = buildSessionAutoReview({
      sessionType: "easy",
      plannedDistanceM: 8_000,
      targetPaceLowS: 510,
      targetPaceHighS: 555,
      targetHr: { zoneNumber: 2, minBpm: 155, maxBpm: 171 },
      weatherContext: { tempC: 21, dewPointC: 14 }, // ~127? Wait: 21C=69.8F, 14C=57.2F -> 127; use 18C & 10C -> 64.4+50=114.4 <= 120
      activity: {
        distanceM: 8_000,
        movingTimeS: 3_600,
        avgHr: 176,
        aerobicDecouplingPct: 6.4,
      },
    });
    expect(coolReview.weatherNote).toBeDefined();

    const trulyCoolReview = buildSessionAutoReview({
      sessionType: "easy",
      plannedDistanceM: 8_000,
      targetPaceLowS: 510,
      targetPaceHighS: 555,
      targetHr: { zoneNumber: 2, minBpm: 155, maxBpm: 171 },
      weatherContext: { tempC: 18, dewPointC: 10 }, // 114.4 <= 120
      activity: {
        distanceM: 8_000,
        movingTimeS: 3_600,
        avgHr: 176,
        aerobicDecouplingPct: 6.4,
      },
    });
    expect(trulyCoolReview.weatherNote).toBeNull();
    expect(trulyCoolReview.verdict).toBe("zone_exceeded");
  });

  it("builds FR-41 12-week calendar heatmap with all 5 statuses and zero daily streak", () => {
    const heatSessions: DbSessionRow[] = [
      {
        ...sessions[0]!,
        id: "h1",
        date: "2026-12-07",
        status: "completed",
      },
      {
        ...sessions[0]!,
        id: "h2",
        date: "2026-12-08",
        type: "rest",
        title: "Istirahat",
        status: "scheduled",
      },
      {
        ...sessions[0]!,
        id: "h3",
        date: "2026-12-06",
        status: "skipped",
        purpose: "[Jeda Pemulihan] Dijeda sementara karena sakit.",
      },
      {
        ...sessions[0]!,
        id: "h4",
        date: "2026-12-05",
        status: "scheduled",
      },
      {
        ...sessions[0]!,
        id: "h5",
        date: "2026-12-12",
        status: "scheduled",
      },
    ];

    const heatmap = buildTwelveWeekCalendarHeatmap({
      weeks,
      sessions: heatSessions,
      consistency: [
        {
          weekIndex: 1,
          completedCount: 3,
          totalActiveCount: 4,
          pct: 75,
          tier: "high",
        },
        {
          weekIndex: 2,
          completedCount: 4,
          totalActiveCount: 4,
          pct: 100,
          tier: "high",
        },
      ],
      todayIso: "2026-12-09",
      hasActivePlan: true,
    });

    expect(heatmap.weeks).toHaveLength(12);
    expect(heatmap.statusCounts.completed).toBeGreaterThanOrEqual(1);
    expect(heatmap.statusCounts.planned_rest).toBeGreaterThanOrEqual(1);
    expect(heatmap.statusCounts.sick_pause).toBeGreaterThanOrEqual(1);
    expect(heatmap.statusCounts.missed).toBeGreaterThanOrEqual(1);
    expect(heatmap.statusCounts.upcoming).toBeGreaterThanOrEqual(1);
    expect(heatmap.consecutiveTargetWeeks).toBe(2);
    expect(heatmap.targetStreakSummary).toBe(
      "Target ≥ 70% tercapai 2 minggu berturut-turut",
    );
    expect(JSON.stringify(heatmap)).not.toContain("hari beruntun");
  });

  it("compares similar sessions across 3 cases for FR-42", () => {
    const baseHistSession: DbSessionRow = {
      ...sessions[0]!,
      id: "hist-s",
      date: "2026-12-01",
      type: "easy",
    };

    const faster = buildSimilarSessionComparison({
      currentSession: { id: "cur-s", type: "easy", date: "2026-12-08" },
      currentActivity: {
        id: "cur-a",
        distanceM: 5_000,
        movingTimeS: 2_100, // 7:00/km
        avgHr: 160,
        startedAt: "2026-12-08T06:00:00Z",
      },
      historicalSessions: [baseHistSession],
      historicalActivities: [
        {
          id: "hist-a",
          provider: "garmin",
          matchedSessionId: "hist-s",
          startedAt: "2026-12-01T06:00:00Z",
          distanceM: 5_000,
          movingTimeS: 2_200, // 7:20/km
          avgHr: 162,
          trimp: 50,
          aerobicDecouplingPct: 2,
        },
      ],
    });
    expect(faster.direction).toBe("faster");
    expect(faster.summaryText).toContain("detik/km lebih cepat");

    const equal = buildSimilarSessionComparison({
      currentSession: { id: "cur-s", type: "easy", date: "2026-12-08" },
      currentActivity: {
        id: "cur-a",
        distanceM: 5_000,
        movingTimeS: 2_200,
        avgHr: 161,
        startedAt: "2026-12-08T06:00:00Z",
      },
      historicalSessions: [baseHistSession],
      historicalActivities: [
        {
          id: "hist-a",
          provider: "garmin",
          matchedSessionId: "hist-s",
          startedAt: "2026-12-01T06:00:00Z",
          distanceM: 5_000,
          movingTimeS: 2_205,
          avgHr: 162,
          trimp: 50,
          aerobicDecouplingPct: 2,
        },
      ],
    });
    expect(equal.direction).toBe("equal");

    const none = buildSimilarSessionComparison({
      currentSession: { id: "cur-s", type: "easy", date: "2026-12-08" },
      currentActivity: {
        id: "cur-a",
        distanceM: 5_000,
        movingTimeS: 2_100,
        avgHr: 160,
        startedAt: "2026-12-08T06:00:00Z",
      },
      historicalSessions: [baseHistSession],
      historicalActivities: [],
    });
    expect(none.direction).toBe("none");
  });

  it("builds FR-43 race reports and FR-44 personal records with spike rejection", () => {
    const reports = buildRaceReports({
      activities: [
        {
          id: "r-neg",
          provider: "fit_file",
          matchedSessionId: null,
          startedAt: "2026-12-07T06:00:00Z",
          distanceM: 10_000,
          movingTimeS: 3_000,
          avgHr: 178,
          trimp: 120,
          aerobicDecouplingPct: 3.2,
          isRaceFlag: true,
          telemetrySummary: {
            firstHalfPaceSecPerKm: 306,
            secondHalfPaceSecPerKm: 294,
            fiveKmSplits: [
              { kmLabel: "0–5 km", durationS: 1530, paceSecPerKm: 306 },
              { kmLabel: "5–10 km", durationS: 1470, paceSecPerKm: 294 },
            ],
            bestEfforts: { d5kS: 1470, d10kS: 3000 },
            hasImpossiblePaceSpike: false,
          },
        },
        {
          id: "r-pos",
          provider: "fit_file",
          matchedSessionId: null,
          startedAt: "2026-11-10T06:00:00Z",
          distanceM: 10_000,
          movingTimeS: 3_300,
          avgHr: 182,
          trimp: 130,
          aerobicDecouplingPct: 8.5,
          isRaceFlag: true,
          telemetrySummary: {
            firstHalfPaceSecPerKm: 318,
            secondHalfPaceSecPerKm: 342,
            fiveKmSplits: [],
            bestEfforts: {},
            hasImpossiblePaceSpike: false,
          },
        },
        {
          id: "r-nosplit",
          provider: "manual",
          matchedSessionId: null,
          startedAt: "2026-10-01T06:00:00Z",
          distanceM: 5_000,
          movingTimeS: 1_550,
          avgHr: null,
          trimp: null,
          aerobicDecouplingPct: null,
          isRaceFlag: true,
          telemetrySummary: null,
        },
      ],
      sessions,
      preRaceVdot: 40,
      preRaceWeeklyKm4w: 30,
    });
    expect(reports).toHaveLength(3);
    expect(reports[0]?.splitVerdict).toBe("negative");
    expect(reports[0]?.fiveKmSplits).toHaveLength(2);
    expect(reports[1]?.splitVerdict).toBe("positive");
    expect(reports[1]?.hasLateHrDrift).toBe(true);
    expect(reports[2]?.splitVerdict).toBe("no_splits");

    // FR-44 PR extraction from continuous telemetry samples + spike rejection (<2:30/km)
    const samples = Array.from({ length: 120 }, (_, i) => ({
      elapsedSec: i * 15,
      speedMps: 3.6, // ~4:38/km steady, 120 * 15 * 3.6 = 6480m
    }));
    const tel = extractActivityTelemetrySplits(samples);
    expect(tel?.bestEfforts.d5kS).toBeGreaterThan(1350);

    const prs = computePersonalRecords({
      activities: [
        {
          id: "pr-valid-new",
          provider: "fit_file",
          matchedSessionId: null,
          startedAt: "2026-12-07T06:00:00Z",
          distanceM: 6_480,
          movingTimeS: 1_800,
          avgHr: 170,
          trimp: 80,
          aerobicDecouplingPct: 2,
          telemetrySummary: tel,
        },
        {
          id: "pr-valid-slower",
          provider: "garmin",
          matchedSessionId: null,
          startedAt: "2026-11-20T06:00:00Z",
          distanceM: 5_000,
          movingTimeS: 1_650,
          avgHr: 165,
          trimp: 65,
          aerobicDecouplingPct: 3,
          telemetrySummary: null,
        },
        {
          id: "pr-gps-spike",
          provider: "gpx_file",
          matchedSessionId: null,
          startedAt: "2026-12-08T06:00:00Z",
          distanceM: 5_000,
          movingTimeS: 600, // 2:00/km impossible GPS glitch -> MUST BE REJECTED
          avgHr: 140,
          trimp: 20,
          aerobicDecouplingPct: null,
          telemetrySummary: null,
        },
      ],
    });
    const fiveK = prs.find((p) => p.distanceKey === "5K");
    expect(fiveK?.bestTimeS).toBe(tel?.bestEfforts.d5kS);
    expect(fiveK?.achievedDateIso).toBe("2026-12-07");

    // Longer-run upper bound prevents 5K PR from being slower than a faster 10K run
    // even before per-second stream bestEfforts are backfilled
    const longerFallbackPrs = computePersonalRecords({
      activities: [
        {
          id: "slow-5k",
          provider: "intervals_icu",
          matchedSessionId: null,
          startedAt: "2026-08-28T06:00:00Z",
          distanceM: 5_189,
          movingTimeS: 2_228, // ~7:09/km -> 35:47
          avgHr: 165,
          trimp: 60,
          aerobicDecouplingPct: null,
          telemetrySummary: null,
        },
        {
          id: "fast-10k-no-stream",
          provider: "intervals_icu",
          matchedSessionId: null,
          startedAt: "2026-11-07T06:00:00Z",
          distanceM: 10_342,
          movingTimeS: 3_950, // ~6:22/km -> 5K <= 31:50
          avgHr: 175,
          trimp: 110,
          aerobicDecouplingPct: null,
          telemetrySummary: null,
        },
      ],
    });
    const fallback5k = longerFallbackPrs.find((p) => p.distanceKey === "5K");
    expect(fallback5k?.bestTimeS).toBeLessThanOrEqual(1_915);
    expect(fallback5k?.achievedDateIso).toBe("2026-11-07");
    expect(fallback5k?.sourceLabel).toBe("Rata-rata lari lebih panjang");

    // Brief 1-sample GPS glitch inside an otherwise valid run should not discard the run
    const glitchSamples = Array.from({ length: 120 }, (_, i) => ({
      elapsedSec: i * 15,
      speedMps: i === 25 ? 10.5 : 3.6,
    }));
    const glitchTel = extractActivityTelemetrySplits(glitchSamples);
    expect(glitchTel?.hasImpossiblePaceSpike).toBe(false);
    expect(glitchTel?.bestEfforts.d5kS).toBeGreaterThan(1350);

    // Local timezone date formatting aligns morning WIB runs (UTC previous night) with Garmin date
    const tzPrs = computePersonalRecords({
      timezone: "Asia/Jakarta",
      activities: [
        {
          id: "hm-morning-wib",
          provider: "intervals_icu",
          matchedSessionId: null,
          startedAt: "2026-06-13T22:30:00Z", // 2026-06-14 05:30 WIB
          distanceM: 21_255,
          movingTimeS: 8_171,
          avgHr: 175,
          trimp: 190,
          aerobicDecouplingPct: null,
          telemetrySummary: null,
        },
      ],
    });
    expect(tzPrs.find((p) => p.distanceKey === "21K")?.achievedDateIso).toBe(
      "2026-06-14",
    );
  });

  it("prepends historical watch weeks for Week-1 plans and filters high-HR outliers in easy trend", () => {
    const week1StartSession: DbSessionRow = {
      ...sessions[0]!,
      id: "fresh-w1-s1",
      planWeekId: "w1",
      date: "2026-12-14",
      type: "easy",
      title: "Lari Santai",
      plannedDistanceM: 5_000,
      plannedDurationS: 2_100,
      targetPaceLowS: 480,
      targetPaceHighS: 540,
      targetRpe: 4,
      status: "scheduled",
    };
    const watchHistory: ProgressActivityInput[] = [
      {
        id: "hist-1",
        provider: "intervals_icu",
        matchedSessionId: null,
        startedAt: "2026-11-24T06:00:00Z", // 3 weeks before 2026-12-14
        distanceM: 6_000,
        movingTimeS: 3_180, // 8:50/km
        avgHr: 152,
        trimp: 55,
        aerobicDecouplingPct: 2.0,
      },
      {
        id: "hist-2",
        provider: "intervals_icu",
        matchedSessionId: null,
        startedAt: "2026-12-03T06:00:00Z", // 2 weeks before
        distanceM: 7_000,
        movingTimeS: 3_360, // 8:00/km
        avgHr: 148,
        trimp: 60,
        aerobicDecouplingPct: 1.5,
      },
      {
        id: "hist-race-outlier",
        provider: "intervals_icu",
        matchedSessionId: null,
        startedAt: "2026-12-07T06:00:00Z",
        distanceM: 10_000,
        movingTimeS: 3_560, // 5:56/km race effort
        avgHr: 192, // high-HR outlier above easy cap
        trimp: 145,
        aerobicDecouplingPct: 4.5,
      },
    ];

    const vol = computeWeeklyVolumeSeries({
      weeks: [weeks[0]!],
      sessions: [week1StartSession],
      logs: [],
      activities: watchHistory,
      todayIso: "2026-12-14",
    });
    expect(vol.series.some((p) => p.isHistorical && p.actualKm > 0)).toBe(true);
    expect(vol.series[vol.series.length - 1]?.label).toBe("M1");

    const trend = computeEasyPaceHrTrend({
      sessions: [week1StartSession],
      logs: [],
      activities: watchHistory,
      hrMax: 205,
      easyHrMaxBpm: 165,
    });
    // High-HR race (192 bpm) is excluded so Easy Run efficiency reflects actual easy runs
    expect(trend.points.map((p) => p.avgHr)).toEqual([152, 148]);
    expect(trend.verdict).toBe("improving");
    expect(trend.verdictLabel).toBe("Meningkat");

    const verdict = computeProgressOverallVerdict({
      activities: watchHistory,
      easyTrend: trend.points,
      easyTrendVerdict: trend.verdict,
      easyTrendVerdictLabel: trend.verdictLabel,
      banister: {
        series: [
          { date: "2026-11-17", dailyLoad: 0, ctl: 18, atl: 14, tsb: 4 },
          { date: "2026-12-14", dailyLoad: 0, ctl: 24.5, atl: 21, tsb: 3.5 },
        ],
        currentCtl: 24.5,
        currentAtl: 21,
        currentTsb: 3.5,
        formState: "optimal",
        formLabel: "Latihan Pas",
        summary: "Seimbang.",
      },
      todayIso: "2026-12-14",
    });
    expect(verdict.status).toBe("improving");
    expect(verdict.ctlDelta28d).toBe(6.5);
    expect(verdict.signals).toHaveLength(4);
  });

  it("shows elapsed/historical bars instead of blank future weeks in 8-week adherence", () => {
    const heatmap = buildTwelveWeekCalendarHeatmap({
      weeks,
      sessions: [
        {
          ...sessions[0]!,
          id: "w1-today",
          date: "2026-12-14",
          status: "scheduled",
        },
      ],
      consistency: [
        {
          weekIndex: 1,
          completedCount: 0,
          totalActiveCount: 3,
          pct: 0,
          tier: "low",
        },
        {
          weekIndex: 2,
          completedCount: 0,
          totalActiveCount: 3,
          pct: 0,
          tier: "upcoming",
        },
        {
          weekIndex: 3,
          completedCount: 0,
          totalActiveCount: 3,
          pct: 0,
          tier: "upcoming",
        },
      ],
      todayIso: "2026-12-14",
      hasActivePlan: true,
      activities: [
        {
          id: "pre-1",
          provider: "intervals_icu",
          matchedSessionId: null,
          startedAt: "2026-12-09T06:00:00Z",
          distanceM: 5_500,
          movingTimeS: 2_300,
          avgHr: 150,
          trimp: 50,
          aerobicDecouplingPct: null,
        },
      ],
    });
    expect(heatmap.eightWeekBars.every((b) => b.tier !== "upcoming")).toBe(
      true,
    );
    expect(heatmap.eightWeekBars.some((b) => b.weekIndex < 0)).toBe(true);
  });

  it("computes race progression deltas, Personal Best flags, and watch candidates for Rekap Lomba", () => {
    const raceActs = [
      {
        id: "r-old-10k",
        provider: "manual",
        matchedSessionId: null,
        startedAt: "2026-06-01T06:00:00Z",
        distanceM: 10_000,
        movingTimeS: 3_750, // 62:30
        avgHr: 174,
        trimp: 120,
        aerobicDecouplingPct: null,
        isRaceFlag: true,
        raceName: "Jakarta 10K",
        surface: "road" as const,
      },
      {
        id: "r-new-10k",
        provider: "intervals_icu",
        matchedSessionId: null,
        startedAt: "2026-11-07T06:00:00Z",
        distanceM: 10_050,
        movingTimeS: 3_565, // 59:25 (faster by 185s)
        avgHr: 178,
        trimp: 140,
        aerobicDecouplingPct: 2.2,
        isRaceFlag: true,
        raceName: "Runfest 10K",
        surface: "road" as const,
      },
      {
        id: "watch-cand",
        provider: "intervals_icu",
        matchedSessionId: null,
        startedAt: "2026-10-15T06:00:00Z",
        distanceM: 5_100,
        movingTimeS: 1_850,
        avgHr: 168,
        trimp: 70,
        aerobicDecouplingPct: null,
        isRaceFlag: false,
      },
    ];

    const reports = buildRaceReports({
      activities: raceActs,
      sessions: [],
      preRaceVdot: 36,
    });
    expect(reports).toHaveLength(2);
    expect(reports[0]?.raceName).toBe("Runfest 10K");
    expect(reports[0]?.isPersonalBest).toBe(true);
    expect(reports[0]?.deltaVsPreviousSec).toBe(-185);
    expect(reports[1]?.isPersonalBest).toBe(false);

    const recapStats = buildRaceRecapStats(reports, []);
    expect(recapStats.totalRaces).toBe(2);
    expect(recapStats.pbTrendSummary).toContain("membaik 3 menit 5 detik");

    const candidates = listWatchRaceCandidates(raceActs, []);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.activityId).toBe("watch-cand");
  });
});
