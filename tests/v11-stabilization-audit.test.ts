import { describe, expect, it } from "vitest";
import { evaluateCoachSafetyIntent } from "@/lib/coach/interactive-coach";
import {
  buildComparableWorkoutCandidates,
  compareTwoWorkouts,
} from "@/lib/training/comparison";
import {
  extractActivityTelemetrySplits,
  extractKmSplitsFromStreams,
} from "@/lib/training/match";
import {
  computeWeeklyVolumeSeries,
  formatPaceSecPerKmId,
} from "@/lib/training/progress";
import {
  buildRaceReports,
  type RaceActivityWithRaw,
} from "@/lib/training/progress-v5";
import { buildRaceDayPlan } from "@/lib/training/race-planner";
import { isMonthlyLlmBudgetExhausted } from "@/services/coach.service";

describe("v1.1 Stabilization & Audit Regressions", () => {
  it("rolls over fractional pace seconds at :59.7 to next minute cleanly instead of :60", () => {
    expect(formatPaceSecPerKmId(359.7)).toBe("6:00/km");
    expect(formatPaceSecPerKmId(299.6)).toBe("5:00/km");
    expect(formatPaceSecPerKmId(300.2)).toBe("5:00/km");
  });

  it("formats race planner estimated durations without '1 jam 60 menit' overflow", () => {
    const plan = buildRaceDayPlan({
      distanceM: 21_100,
      plannedDurationS: 7_190, // 1:59:50 rounds to 2 jam 0 menit
      surface: "road",
      targetTimeS: 7_190,
    });
    expect(plan.estimatedDurationLabel).toBe("2 jam");
    expect(plan.estimatedDurationLabel).not.toContain("60 menit");
  });

  it("blocks bilingual pain/illness queries in Coach safety firewall and enforces monthly LLM cap", () => {
    expect(
      evaluateCoachSafetyIntent("My knee is sore and swollen after long run")
        .blocked,
    ).toBe(true);
    expect(
      evaluateCoachSafetyIntent("Lagi demam dan flu berat, boleh tetap lari?")
        .blocked,
    ).toBe(true);

    expect(
      evaluateCoachSafetyIntent("Boleh lari santai sore jam 5 nanti?").blocked,
    ).toBe(false);

    expect(
      isMonthlyLlmBudgetExhausted({
        monthCallsUsed: 1500,
        maxCallsEnv: "1500",
      }),
    ).toBe(true);

    expect(
      isMonthlyLlmBudgetExhausted({
        monthCallsUsed: 1499,
        maxCallsEnv: "1500",
      }),
    ).toBe(false);
  });

  it("excludes watch-pause elapsed gaps from extractKmSplitsFromStreams and extractActivityTelemetrySplits", () => {
    const timeStream: number[] = [];
    const distStream: number[] = [];
    const hrStream: number[] = [];
    const samples: Array<{
      elapsedSec: number;
      speedMps: number;
      hr?: number;
    }> = [];

    // 0..2500m over 0..1250s (10s steps, 2.0 m/s = 8:20/km)
    for (let step = 0; step <= 125; step += 1) {
      const t = step * 10;
      const d = step * 20;
      timeStream.push(t);
      distStream.push(d);
      hrStream.push(155);
      samples.push({ elapsedSec: t, speedMps: 2.0, hr: 155 });
    }

    // Simulate 1700s watch pause at 2500m, then resume 2500m..3500m (500s moving)
    for (let step = 1; step <= 50; step += 1) {
      const t = 1250 + 1700 + step * 10;
      const d = 2500 + step * 20;
      timeStream.push(t);
      distStream.push(d);
      hrStream.push(162);
      samples.push({ elapsedSec: t, speedMps: 2.0, hr: 162 });
    }

    const kmSplits = extractKmSplitsFromStreams({
      timeStream,
      distStream,
      hrStream,
    });
    expect(kmSplits.length).toBeGreaterThanOrEqual(3);
    // Km 3 spans 2000m -> 3000m across the 1700s pause, but moving duration must stay ~500s (not ~2200s!)
    const km3 = kmSplits[2]!;
    expect(km3.kmLabel).toBe("Km 3");
    expect(km3.durationS).toBeLessThanOrEqual(520);
    expect(km3.paceSecPerKm).toBeLessThanOrEqual(520);

    const telemetry = extractActivityTelemetrySplits(samples);
    expect(telemetry).not.toBeNull();
    expect(telemetry!.firstHalfPaceSecPerKm).toBe(500);
    expect(telemetry!.secondHalfPaceSecPerKm).toBe(500);
  });

  it("falls back to clean Garmin laps when legacy kmSplits exceed moving_time by >25% and flags Trail vs Road mismatch", () => {
    const baseNov: RaceActivityWithRaw = {
      id: "act-nov-19",
      provider: "intervals_icu",
      startedAt: "2026-11-18T22:27:10Z", // 2026-11-19 05:27 WIB
      distanceM: 5003,
      movingTimeS: 2573,
      avgHr: 155,
      elevationM: 91,
      trimp: null,
      aerobicDecouplingPct: null,
      surface: "road",
      activityType: "Run",
      activityName: "Surabaya Running",
      matchedSessionId: null,
      isRaceFlag: false,
      telemetrySummary: {
        firstHalfPaceSecPerKm: 518,
        secondHalfPaceSecPerKm: 510,
        fiveKmSplits: [
          { kmLabel: "0–5 km", durationS: 2573, paceSecPerKm: 514 },
        ],
        bestEfforts: { d5kS: 2570 },
        hasImpossiblePaceSpike: false,
        maxHr: 177,
        avgCadenceSpm: 172,
        kmSplits: [
          {
            kmLabel: "Km 1",
            distanceM: 1000,
            durationS: 520,
            paceSecPerKm: 520,
            avgHr: 131,
            maxHr: 155,
            avgCadenceSpm: 170,
            elevGainM: 15,
          },
          {
            kmLabel: "Km 2",
            distanceM: 1000,
            durationS: 520,
            paceSecPerKm: 520,
            avgHr: 150,
            maxHr: 162,
            avgCadenceSpm: 172,
            elevGainM: 18,
          },
          {
            kmLabel: "Km 3",
            distanceM: 1000,
            durationS: 516,
            paceSecPerKm: 516,
            avgHr: 161,
            maxHr: 170,
            avgCadenceSpm: 172,
            elevGainM: 20,
          },
          {
            kmLabel: "Km 4",
            distanceM: 1000,
            durationS: 516,
            paceSecPerKm: 516,
            avgHr: 166,
            maxHr: 174,
            avgCadenceSpm: 173,
            elevGainM: 20,
          },
          {
            kmLabel: "Km 5",
            distanceM: 1003,
            durationS: 501,
            paceSecPerKm: 500,
            avgHr: 169,
            maxHr: 177,
            avgCadenceSpm: 174,
            elevGainM: 18,
          },
        ],
      },
    };

    const trailDec: RaceActivityWithRaw = {
      id: "act-des-19",
      provider: "intervals_icu",
      startedAt: "2026-12-18T22:26:36Z", // 2026-12-19 05:26 WIB
      distanceM: 5002,
      movingTimeS: 3860,
      avgHr: 179,
      elevationM: 442,
      trimp: null,
      aerobicDecouplingPct: null,
      surface: "trail",
      activityType: "TrailRun",
      activityName: "Mojokerto Trail Running",
      matchedSessionId: null,
      isRaceFlag: false,
      telemetrySummary: {
        firstHalfPaceSecPerKm: 1824,
        secondHalfPaceSecPerKm: 600,
        fiveKmSplits: [],
        bestEfforts: {},
        hasImpossiblePaceSpike: false,
        maxHr: 203,
        avgCadenceSpm: 131,
        // Legacy corrupted kmSplits summing to ~6200s (> 1.25x movingTimeS 3860s)
        kmSplits: [
          {
            kmLabel: "Km 1",
            distanceM: 1000,
            durationS: 887,
            paceSecPerKm: 887,
            avgHr: 170,
            maxHr: 185,
            avgCadenceSpm: 120,
            elevGainM: 110,
          },
          {
            kmLabel: "Km 2",
            distanceM: 1000,
            durationS: 1382,
            paceSecPerKm: 1382,
            avgHr: 180,
            maxHr: 196,
            avgCadenceSpm: 112,
            elevGainM: 160,
          },
          {
            kmLabel: "Km 3",
            distanceM: 1000,
            durationS: 2681,
            paceSecPerKm: 2681,
            avgHr: 172,
            maxHr: 194,
            avgCadenceSpm: 128,
            elevGainM: 120,
          },
          {
            kmLabel: "Km 4",
            distanceM: 1000,
            durationS: 478,
            paceSecPerKm: 478,
            avgHr: 197,
            maxHr: 203,
            avgCadenceSpm: 150,
            elevGainM: 25,
          },
          {
            kmLabel: "Km 5",
            distanceM: 1002,
            durationS: 772,
            paceSecPerKm: 771,
            avgHr: 190,
            maxHr: 198,
            avgCadenceSpm: 145,
            elevGainM: 27,
          },
        ],
        // Clean Garmin watch moving laps
        laps: [
          {
            lapNumber: 1,
            type: "work",
            distanceM: 1000,
            durationS: 888,
            paceSecPerKm: 888,
            avgHr: 170,
            maxHr: 185,
            avgCadenceSpm: 120,
            avgStrideM: null,
            elevGainM: 110,
          },
          {
            lapNumber: 2,
            type: "work",
            distanceM: 1000,
            durationS: 1383,
            paceSecPerKm: 1383,
            avgHr: 180,
            maxHr: 196,
            avgCadenceSpm: 112,
            avgStrideM: null,
            elevGainM: 160,
          },
          {
            lapNumber: 3,
            type: "work",
            distanceM: 1000,
            durationS: 949,
            paceSecPerKm: 949,
            avgHr: 172,
            maxHr: 194,
            avgCadenceSpm: 128,
            avgStrideM: null,
            elevGainM: 120,
          },
          {
            lapNumber: 4,
            type: "work",
            distanceM: 1000,
            durationS: 479,
            paceSecPerKm: 479,
            avgHr: 197,
            maxHr: 203,
            avgCadenceSpm: 150,
            avgStrideM: null,
            elevGainM: 25,
          },
          {
            lapNumber: 5,
            type: "work",
            distanceM: 1002,
            durationS: 515,
            paceSecPerKm: 514,
            avgHr: 190,
            maxHr: 198,
            avgCadenceSpm: 145,
            avgStrideM: null,
            elevGainM: 27,
          },
        ],
      },
    };

    const candidates = buildComparableWorkoutCandidates({
      activities: [baseNov, trailDec],
      sessions: [],
      logs: [],
      timezone: "Asia/Jakarta",
    });
    expect(candidates).toHaveLength(2);
    const candNov = candidates.find((c) => c.activityId === "act-nov-19")!;
    const candDec = candidates.find((c) => c.activityId === "act-des-19")!;
    expect(candNov.dateIso).toBe("2026-11-19");
    expect(candDec.dateIso).toBe("2026-12-19");
    expect(candDec.surface).toBe("trail");

    const comparison = compareTwoWorkouts({
      sessionA: candNov,
      sessionB: candDec,
      allCandidates: candidates,
    });
    expect(comparison.comparabilityLevel).toBe("partial");
    expect(comparison.comparabilityWarning).toContain("Trail");
    expect(comparison.comparabilityWarning).toContain("medan/tanjakan");
    expect(comparison.comparabilityWarning).toContain("+442 m");
    expect(comparison.splitRows.some((r) => r.paceBLabel === "44:41/km")).toBe(
      false,
    );
    expect(comparison.splitRows[2]!.paceBLabel).toBe("15:49/km");
  });

  it("groups early-morning WIB runs (22:27Z UTC previous day) into correct WIB date across reports and weekly volume", () => {
    const sundayNightUtcMondayMorningWib: RaceActivityWithRaw = {
      id: "act-mon-wib",
      provider: "intervals_icu",
      startedAt: "2026-11-15T22:27:10Z", // 2026-11-16 05:27 WIB (Monday!)
      distanceM: 5000,
      movingTimeS: 1800,
      avgHr: 150,
      trimp: null,
      aerobicDecouplingPct: null,
      matchedSessionId: null,
      isRaceFlag: true,
    };

    const reports = buildRaceReports({
      activities: [sundayNightUtcMondayMorningWib],
      sessions: [],
      preRaceVdot: 40,
      timezone: "Asia/Jakarta",
    });
    expect(reports[0]!.dateIso).toBe("2026-11-16");

    const volume = computeWeeklyVolumeSeries({
      weeks: [],
      sessions: [],
      logs: [],
      activities: [
        {
          id: sundayNightUtcMondayMorningWib.id,
          provider: sundayNightUtcMondayMorningWib.provider,
          startedAt: sundayNightUtcMondayMorningWib.startedAt,
          distanceM: sundayNightUtcMondayMorningWib.distanceM,
          movingTimeS: sundayNightUtcMondayMorningWib.movingTimeS,
          avgHr: sundayNightUtcMondayMorningWib.avgHr,
          trimp: null,
          aerobicDecouplingPct: null,
          matchedSessionId: null,
        },
      ],
      todayIso: "2026-11-22",
      timezone: "Asia/Jakarta",
    });
    // Week starting 2026-11-16 is index 7 (last of the 8-week window ending 2026-11-22)
    expect(volume.series[7]!.actualKm).toBe(5);
    expect(volume.series[6]!.actualKm).toBe(0);
  });
});
