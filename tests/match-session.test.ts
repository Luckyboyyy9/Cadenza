import { describe, expect, it } from "vitest";
import type { DbSessionRow } from "@/lib/training/dashboard";
import { computeAerobicDecoupling, matchSession } from "@/lib/training/match";

const candidateSessions: DbSessionRow[] = [
  {
    id: "sess-1",
    planWeekId: "w1",
    date: "2026-12-09",
    type: "tempo",
    title: "Cruise Tempo",
    purpose: null,
    plannedDistanceM: 8_000,
    plannedDurationS: 2_600,
    structure: [],
    targetPaceLowS: 300,
    targetPaceHighS: 320,
    targetRpe: 7,
    status: "scheduled",
    movedFrom: null,
  },
  {
    id: "sess-2",
    planWeekId: "w1",
    date: "2026-12-10",
    type: "easy",
    title: "Easy Run",
    purpose: null,
    plannedDistanceM: 5_000,
    plannedDurationS: 1_800,
    structure: [],
    targetPaceLowS: 350,
    targetPaceHighS: 390,
    targetRpe: 3,
    status: "scheduled",
    movedFrom: null,
  },
  {
    id: "sess-rest",
    planWeekId: "w1",
    date: "2026-12-08",
    type: "rest",
    title: "Rest Day",
    purpose: null,
    plannedDistanceM: 0,
    plannedDurationS: 0,
    structure: [],
    targetPaceLowS: null,
    targetPaceHighS: null,
    targetRpe: null,
    status: "scheduled",
    movedFrom: null,
  },
];

describe("matchSession & computeAerobicDecoupling", () => {
  it("matches exact same-day running activity cleanly", () => {
    const res = matchSession({
      activity: {
        startedAtIso: "2026-12-09T00:00:00.000Z", // 07:00 WIB on 2026-12-09
        distanceM: 8_150,
        movingTimeS: 2_650,
        isRunSport: true,
      },
      candidateSessions,
      timezone: "Asia/Jakarta",
    });

    expect(res.matchedSessionId).toBe("sess-1");
    expect(res.confidence).toBe("exact");
  });

  it("matches +/- 1 day close session and prevents double-matching", () => {
    const alreadyMatched = new Set(["sess-1"]);
    const res = matchSession({
      activity: {
        startedAtIso: "2026-12-09T00:00:00.000Z",
        distanceM: 5_200,
        movingTimeS: 1_850,
        isRunSport: true,
      },
      candidateSessions,
      alreadyMatchedSessionIds: alreadyMatched,
      timezone: "Asia/Jakarta",
    });

    expect(res.matchedSessionId).toBe("sess-2");
    expect(res.confidence).toBe("close");
  });

  it("returns none when no planned running session exists in +/-1 day window", () => {
    const res = matchSession({
      activity: {
        startedAtIso: "2026-12-20T00:00:00.000Z",
        distanceM: 5_000,
        movingTimeS: 1_800,
        isRunSport: true,
      },
      candidateSessions,
      timezone: "Asia/Jakarta",
    });

    expect(res.matchedSessionId).toBeNull();
    expect(res.confidence).toBe("none");
  });

  it("computes positive aerobic decoupling for steady >= 45m runs with cardiac drift", () => {
    const samples = Array.from({ length: 60 }, (_, idx) => {
      const elapsedSec = idx * 60; // 0..59 min (>= 45 min)
      const hr = idx < 30 ? 145 : 160; // HR drifts up in second half at constant speed
      return { elapsedSec, speedMps: 3.1, hr };
    });

    const decoupling = computeAerobicDecoupling(samples);
    expect(decoupling).not.toBeNull();
    expect(decoupling!).toBeGreaterThan(5);

    // Runs under 45 minutes return null
    expect(computeAerobicDecoupling(samples.slice(0, 30))).toBeNull();
  });
});
