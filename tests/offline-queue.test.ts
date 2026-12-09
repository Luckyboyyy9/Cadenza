import { describe, expect, it } from "vitest";
import {
  applyOfflineQueueToSessions,
  enqueueOrDeduplicateMutation,
  mergeOfflineLogWithWatchActivity,
  resolveLastWriteWinsConflict,
  slicePlanWindow14Days,
  type OfflineMutation,
} from "@/lib/pwa/sync-queue";
import type {
  DbPlanWeekRow,
  DbSessionLogSummary,
  DbSessionRow,
} from "@/lib/training/dashboard";

const userId = "11111111-1111-4111-8111-111111111111";
const sess1Id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const sess2Id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const sess3Id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const sampleWeeks: DbPlanWeekRow[] = [
  { id: "w1", weekIndex: 1, phase: "base", targetKm: 20, isCutback: false },
  { id: "w4", weekIndex: 4, phase: "build", targetKm: 25, isCutback: false },
];

const sampleSessions: DbSessionRow[] = [
  {
    id: sess1Id,
    planWeekId: "w1",
    date: "2026-12-09",
    type: "easy",
    title: "Easy Today",
    purpose: null,
    plannedDistanceM: 5000,
    plannedDurationS: 1800,
    structure: [],
    targetPaceLowS: 350,
    targetPaceHighS: 390,
    targetRpe: 3,
    status: "scheduled",
    movedFrom: null,
  },
  {
    id: sess2Id,
    planWeekId: "w1",
    date: "2026-12-15",
    type: "tempo",
    title: "Tempo In Window",
    purpose: null,
    plannedDistanceM: 7000,
    plannedDurationS: 2200,
    structure: [],
    targetPaceLowS: 300,
    targetPaceHighS: 320,
    targetRpe: 7,
    status: "scheduled",
    movedFrom: null,
  },
  {
    id: sess3Id,
    planWeekId: "w4",
    date: "2027-01-05", // Outside +14 days window
    type: "long_run",
    title: "Future Long Run",
    purpose: null,
    plannedDistanceM: 14000,
    plannedDurationS: 5000,
    structure: [],
    targetPaceLowS: 360,
    targetPaceHighS: 400,
    targetRpe: 4,
    status: "scheduled",
    movedFrom: null,
  },
];

const sampleLogs: DbSessionLogSummary[] = [
  {
    sessionId: sess1Id,
    actualDistanceM: 5000,
    actualDurationS: 1800,
    rpe: 4,
    feeling: "good",
  },
];

describe("PWA offline cache & sync queue", () => {
  it("slices plan snapshot strictly to -2..+14 day window", () => {
    const sliced = slicePlanWindow14Days({
      weeks: sampleWeeks,
      sessions: sampleSessions,
      logs: sampleLogs,
      todayIso: "2026-12-09",
    });

    expect(sliced.sessions.map((s) => s.id)).toEqual([sess1Id, sess2Id]);
    expect(sliced.weeks.map((w) => w.id)).toEqual(["w1"]);
    expect(sliced.logs).toHaveLength(1);
  });

  it("deduplicates same-session queue mutations keeping newest timestamp", () => {
    const m1: OfflineMutation = {
      id: "m1",
      userId,
      type: "quick_complete",
      sessionId: sess1Id,
      clientUpdatedAt: "2026-12-09T08:00:00.000Z",
    };
    const m2: OfflineMutation = {
      id: "m2",
      userId,
      type: "skip_session",
      sessionId: sess1Id,
      clientUpdatedAt: "2026-12-09T09:00:00.000Z",
    };

    const q1 = enqueueOrDeduplicateMutation([], m1);
    const q2 = enqueueOrDeduplicateMutation(q1, m2);
    expect(q2).toHaveLength(1);
    expect(q2[0].id).toBe("m2");
  });

  it("resolves Last-Write-Wins conflicts accurately by timestamp", () => {
    expect(
      resolveLastWriteWinsConflict({
        clientUpdatedAt: "2026-12-09T10:00:00.000Z",
        serverUpdatedAt: null,
      }),
    ).toBe("client_wins");

    expect(
      resolveLastWriteWinsConflict({
        clientUpdatedAt: "2026-12-09T10:00:00.000Z",
        serverUpdatedAt: "2026-12-09T09:30:00.000Z",
      }),
    ).toBe("client_wins");

    expect(
      resolveLastWriteWinsConflict({
        clientUpdatedAt: "2026-12-09T10:00:00.000Z",
        serverUpdatedAt: "2026-12-09T10:05:00.000Z",
      }),
    ).toBe("server_wins");
  });

  it("overlays pending offline mutations optimistically onto cached sessions", () => {
    const queue: OfflineMutation[] = [
      {
        id: "m-log",
        userId,
        type: "manual_log",
        sessionId: sess1Id,
        payload: {
          actualDistanceKm: 5.2,
          actualDurationMin: 30,
          rpe: 4,
          feeling: "good",
        },
        clientUpdatedAt: "2026-12-09T10:00:00.000Z",
      },
      {
        id: "m-skip",
        userId,
        type: "skip_session",
        sessionId: sess2Id,
        clientUpdatedAt: "2026-12-09T10:05:00.000Z",
      },
    ];

    const updated = applyOfflineQueueToSessions(sampleSessions, queue);
    expect(updated[0].status).toBe("completed");
    expect(updated[1].status).toBe("skipped");
    expect(updated[2].status).toBe("scheduled");
  });

  it("preserves watch telemetry when merging conflicting offline manual logs", () => {
    const merged = mergeOfflineLogWithWatchActivity({
      manualPayload: {
        actualDistanceKm: 4.5,
        actualDurationMin: 28,
        rpe: 5,
        feeling: "tired",
        notes: "Kaki agak berat pas sore",
      },
      watchActivity: {
        distanceM: 5240,
        movingTimeS: 2760, // 46 min
      },
    });

    expect(merged.actualDistanceKm).toBe(5.24);
    expect(merged.actualDurationMin).toBe(46);
    expect(merged.rpe).toBe(5);
    expect(merged.feeling).toBe("tired");
    expect(merged.notes).toBe("Kaki agak berat pas sore");
  });
});
