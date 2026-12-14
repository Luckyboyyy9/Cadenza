import FitParser from "fit-file-parser";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchIntervalsActivities,
  fetchIntervalsActivitiesDetailed,
  fetchIntervalsAthlete,
  formatSessionToIntervalsWorkoutText,
  isIntervalsRunType,
} from "@/lib/integrations/intervals/client";
import {
  buildZwoXml,
  encodeWorkoutFitBuffer,
  type ExportableSessionWorkout,
} from "@/lib/integrations/workouts/workout-exporter";
import {
  computeBanisterFitnessSeries,
  computeGradeAdjustedPaceSecPerKm,
} from "@/lib/training/progress";
import { adjustPaceForTropicalWeather } from "@/lib/training/zones";
import { calculateDewPointFromHumidity } from "@/components/training/tropical-pace-calculator";
import { notifyNewActivityReceived } from "@/services/activity-import.service";
import { GET as intervalsCronGet } from "@/app/api/cron/intervals-sync/route";

const sampleWorkout: ExportableSessionWorkout = {
  id: "11111111-1111-4111-8111-111111111111",
  date: "2026-12-10",
  type: "interval",
  title: "Interval VO2max 5x800m",
  purpose: "Meningkatkan kapasitas aerobik puncak & efisiensi langkah cepat.",
  plannedDistanceM: 9000,
  plannedDurationS: 2700,
  targetPaceLowS: 255,
  targetPaceHighS: 270,
  targetRpe: 8,
  structure: [
    {
      label: "Pemanasan Easy",
      durationSec: 600,
      zone: "easy",
      targetPaceLowS: 345,
      targetPaceHighS: 375,
    },
    {
      label: "Ulang 800m Cepat",
      distanceM: 800,
      zone: "interval",
      targetPaceLowS: 250,
      targetPaceHighS: 265,
      repeats: 5,
      recoverySec: 90,
    },
    {
      label: "Pendinginan Santai",
      durationSec: 600,
      zone: "recovery",
      targetPaceLowS: 360,
      targetPaceHighS: 390,
    },
  ],
};

describe("Structured Workout Export (.FIT & .ZWO)", () => {
  it("encodes valid Garmin/COROS FIT binary workout readable by FitParser", async () => {
    const bytes = encodeWorkoutFitBuffer(
      sampleWorkout,
      new Date("2026-12-09T06:00:00Z"),
    );
    expect(bytes.byteLength).toBeGreaterThan(100);
    // ".FIT" ASCII signature at bytes 8..11 of header
    expect(Buffer.from(bytes.subarray(8, 12)).toString("ascii")).toBe(".FIT");

    const parser = new FitParser({ force: true, mode: "list" });
    const parsed = await parser.parseAsync(
      Buffer.from(bytes) as Buffer<ArrayBuffer>,
    );
    expect(parsed.file_ids?.[0]?.type).toBe("workout");
    expect(parsed.workout).toBeDefined();
    expect(parsed.workout_step).toBeDefined();
  });

  it("builds valid escaped .ZWO XML with intervals, warmup, and cooldown", () => {
    const xml = buildZwoXml({
      ...sampleWorkout,
      title: "Tempo & Stride <Fast>",
    });
    expect(xml).toContain("<sportType>run</sportType>");
    expect(xml).toContain("<name>Tempo &amp; Stride &lt;Fast&gt;</name>");
    expect(xml).toContain('<Warmup Duration="600"');
    expect(xml).toContain('<IntervalsT Repeat="5"');
    expect(xml).toContain('OffDuration="90"');
    expect(xml).toContain('<Cooldown Duration="600"');
  });
});

describe("Intervals.icu Client & Workout Formatter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("formats structured workout text compatible with Intervals.icu syntax", () => {
    const text = formatSessionToIntervalsWorkoutText(sampleWorkout);
    expect(text).toContain("Pemanasan Easy 10m 5:45-6:15/km Pace");
    expect(text).toContain("5x");
    expect(text).toContain("Ulang 800m Cepat 800m 4:10-4:25/km Pace");
    expect(text).toContain("Pemulihan 90s 65% Pace");
  });

  it("recognizes running activity types only", () => {
    expect(isIntervalsRunType("Run")).toBe(true);
    expect(isIntervalsRunType("TrailRun")).toBe(true);
    expect(isIntervalsRunType("VirtualRun")).toBe(true);
    expect(isIntervalsRunType("Ride")).toBe(false);
    expect(isIntervalsRunType(null)).toBe(false);
  });

  it("authenticates Basic Auth header and validates athlete + activity schemas", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "i9981", name: "Budi Pelari" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: "act_1",
              type: "Run",
              start_date_local: "2026-12-08T06:00:00",
              distance: 8200,
              moving_time: 2740,
              average_heartrate: 151,
              total_elevation_gain: 65,
              icu_training_load: 78,
            },
          ]),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

    const athlete = await fetchIntervalsAthlete({ apiKey: "secret-key-123" });
    expect(athlete.id).toBe("i9981");
    expect(athlete.name).toBe("Budi Pelari");

    const authHeader =
      (fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>)
        ?.Authorization ?? "";
    expect(authHeader).toBe(
      `Basic ${Buffer.from("API_KEY:secret-key-123").toString("base64")}`,
    );

    const activities = await fetchIntervalsActivities({
      apiKey: "secret-key-123",
      athleteId: "i9981",
      oldestIso: "2026-12-01",
      newestIso: "2026-12-09",
    });
    expect(activities).toHaveLength(1);
    expect(activities[0]?.distance).toBe(8200);
  });

  it("counts Strava-restricted stubs separately without failing valid Garmin runs", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            id: "i900",
            source: "STRAVA",
            _note: "STRAVA activities are not available via the API",
          },
          {
            id: "i901",
            type: "Run",
            start_date_local: "2026-12-13T06:00:00",
            distance: 10000,
            moving_time: 3600,
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const detailed = await fetchIntervalsActivitiesDetailed({
      apiKey: "secret-key-123",
      athleteId: "i9981",
      oldestIso: "2026-12-01",
      newestIso: "2026-12-14",
    });
    expect(detailed.rawCount).toBe(2);
    expect(detailed.stravaRestrictedCount).toBe(1);
    expect(detailed.activities).toHaveLength(1);
    expect(detailed.activities[0]?.id).toBe("i901");
  });
});

describe("Banister CTL/ATL/TSB, GAP & Tropical Humidity", () => {
  it("computes faster Grade-Adjusted Pace on uphill elevation gain", () => {
    const flatGap = computeGradeAdjustedPaceSecPerKm({
      distanceM: 10_000,
      movingTimeS: 3_000, // 5:00/km
      elevationM: 0,
    });
    const hillyGap = computeGradeAdjustedPaceSecPerKm({
      distanceM: 10_000,
      movingTimeS: 3_000,
      elevationM: 300, // 3% avg grade
    });
    expect(flatGap).toBe(300);
    expect(hillyGap).not.toBeNull();
    expect(hillyGap!).toBeLessThan(flatGap!);
  });

  it("identifies fatigued vs fresh TSB states accurately", () => {
    const heavyWeek = computeBanisterFitnessSeries({
      todayIso: "2026-12-09",
      sessions: [],
      logs: [],
      activities: [
        "2026-12-05",
        "2026-12-06",
        "2026-12-07",
        "2026-12-08",
        "2026-12-09",
      ].map((d, idx) => ({
        id: `a${idx}`,
        provider: "intervals_icu",
        matchedSessionId: null,
        startedAt: `${d}T06:00:00Z`,
        distanceM: 15_000,
        movingTimeS: 5_000,
        avgHr: 165,
        trimp: 180,
        aerobicDecouplingPct: null,
      })),
    });

    expect(heavyWeek.currentAtl).toBeGreaterThan(heavyWeek.currentCtl);
    expect(heavyWeek.currentTsb).toBeLessThan(-15);
    expect(heavyWeek.formState).toBe("fatigued");

    const tapered = computeBanisterFitnessSeries({
      todayIso: "2026-12-09",
      sessions: [],
      logs: [],
      activities: Array.from({ length: 14 }, (_, idx) => {
        const day = String(idx + 1).padStart(2, "0");
        return {
          id: `t${idx}`,
          provider: "fit_file",
          matchedSessionId: null,
          startedAt: `2026-11-${day}T06:00:00Z`,
          distanceM: 14_000,
          movingTimeS: 4_500,
          avgHr: 160,
          trimp: 150,
          aerobicDecouplingPct: null,
        };
      }),
    });

    expect(tapered.currentCtl).toBeGreaterThan(tapered.currentAtl);
    expect(tapered.currentTsb).toBeGreaterThan(5);
    expect(tapered.formState).toBe("fresh");
  });

  it("converts Jakarta temp & humidity into tropical dew point adjustment", () => {
    const dp = calculateDewPointFromHumidity(31, 85);
    expect(dp).toBeGreaterThan(26);
    const adj = adjustPaceForTropicalWeather(31, dp);
    expect(adj.recommendedMode).not.toBe("pace");
    expect(adj.slowdownPctLow).toBeGreaterThan(0);
  });
});

describe("Background Auto-Sync Cron & New Activity Push Guard", () => {
  it("rejects unauthorized calls to /api/cron/intervals-sync", async () => {
    const req = new Request("http://localhost:3100/api/cron/intervals-sync", {
      headers: { Authorization: "Bearer invalid-token" },
    });
    const res = await intervalsCronGet(req);
    expect(res.status).toBe(401);
  });

  it("skips push dispatch when activity is already synced (isNewActivity = false)", async () => {
    const sent = await notifyNewActivityReceived({
      supabase: {} as never,
      userId: "u-1",
      result: {
        activityId: "a-1",
        isNewActivity: false,
        matchedSessionId: null,
        matchedSessionTitle: null,
        matchConfidence: "none",
        trimp: 72,
        distanceM: 8000,
        movingTimeS: 2700,
        avgHr: 150,
        aerobicDecouplingPct: null,
      },
    });
    expect(sent).toBe(0);
  });
});
