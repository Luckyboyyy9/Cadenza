import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import { upsertActivitiesBatch } from "@/services/activity-import.service";

vi.mock("@/services/plan-view.service", () => ({
  fetchActivePlanBundle: vi.fn(async () => ({
    timezone: "Asia/Jakarta",
    sessions: [
      {
        id: "sess-1",
        planWeekId: "w1",
        date: "2026-12-09",
        type: "easy" as const,
        title: "Easy Run",
        purpose: null,
        plannedDistanceM: 5_000,
        plannedDurationS: 1_800,
        structure: [],
        targetPaceLowS: 350,
        targetPaceHighS: 390,
        targetRpe: 3,
        status: "scheduled" as const,
        movedFrom: null,
      },
    ],
  })),
}));

function createMockSupabase(existingRows: Array<Record<string, unknown>>) {
  let upsertCalls = 0;
  let lastUpsertedRows: Array<Record<string, unknown>> = [];
  let activitySelectCalls = 0;
  const sessionUpdateIds: string[][] = [];
  const insertedLogs: Array<Record<string, unknown>> = [];

  const mock = {
    from(table: string) {
      if (table === "fitness_snapshots") {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: { hr_max: 190, hr_rest: 55 },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "activities") {
        return {
          select: () => {
            activitySelectCalls += 1;
            return {
              eq: async () => ({
                data: existingRows,
                error: null,
              }),
            };
          },
          upsert: (rows: Array<Record<string, unknown>>) => {
            upsertCalls += 1;
            lastUpsertedRows = rows;
            return {
              select: async () => ({
                data: rows.map((row, idx) => ({
                  id: `upserted-${idx + 1}`,
                  provider: row.provider,
                  external_id: row.external_id,
                })),
                error: null,
              }),
            };
          },
        };
      }
      if (table === "sessions") {
        return {
          update: () => ({
            in: (_col: string, ids: string[]) => {
              sessionUpdateIds.push(ids);
              return {
                eq: async () => ({ error: null }),
              };
            },
          }),
        };
      }
      if (table === "session_logs") {
        return {
          select: () => ({
            in: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }),
          insert: async (rows: Array<Record<string, unknown>>) => {
            insertedLogs.push(...rows);
            return { error: null };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return {
    supabase: mock as unknown as SupabaseClient<Database>,
    stats: () => ({
      upsertCalls,
      lastUpsertedRows,
      activitySelectCalls,
      sessionUpdateIds,
      insertedLogs,
    }),
  };
}

describe("upsertActivitiesBatch (N+1 elimination)", () => {
  it("skips unchanged existing runs and upserts only new runs in a single batch without double-matching", async () => {
    const existing = [
      {
        id: "existing-act-1",
        provider: "intervals_icu",
        external_id: "i838374:old-1",
        matched_session_id: "existing-other-sess",
        distance_m: 6_000,
        moving_time_s: 2_100,
        avg_hr: 146,
        elevation_m: 40,
        aerobic_decoupling_pct: 2.1,
      },
    ];
    const { supabase, stats } = createMockSupabase(existing);

    const results = await upsertActivitiesBatch({
      supabase,
      userId: "user-1",
      activities: [
        // Unchanged existing activity -> should NOT trigger DB upsert
        {
          provider: "intervals_icu",
          externalId: "i838374:old-1",
          startedAtIso: "2026-12-01T06:00:00Z",
          distanceM: 6_000,
          movingTimeS: 2_100,
          avgHr: 146,
          elevationM: 40,
          aerobicDecouplingPct: 2.1,
          isRunSport: true,
        },
        // Two brand new runs on 2026-12-09 -> both upserted in 1 bulk query, only 1 matches sess-1
        {
          provider: "intervals_icu",
          externalId: "i838374:new-1",
          startedAtIso: "2026-12-09T00:00:00.000Z",
          distanceM: 5_100,
          movingTimeS: 1_820,
          avgHr: 145,
          elevationM: 25,
          aerobicDecouplingPct: 1.9,
          isRunSport: true,
        },
        {
          provider: "intervals_icu",
          externalId: "i838374:new-2",
          startedAtIso: "2026-12-09T02:00:00.000Z",
          distanceM: 5_050,
          movingTimeS: 1_810,
          avgHr: 148,
          elevationM: 20,
          aerobicDecouplingPct: 2.4,
          isRunSport: true,
        },
      ],
    });

    const s = stats();
    expect(s.activitySelectCalls).toBe(1);
    expect(s.upsertCalls).toBe(1);
    expect(s.lastUpsertedRows).toHaveLength(2);
    expect(s.sessionUpdateIds).toEqual([["sess-1"]]);
    expect(s.insertedLogs).toHaveLength(1);

    expect(results).toHaveLength(3);
    expect(results[0]?.activityId).toBe("existing-act-1");
    expect(results[0]?.isNewActivity).toBe(false);
    expect(results[1]?.isNewActivity).toBe(true);
    expect(results[1]?.matchedSessionId).toBe("sess-1");
    expect(results[2]?.isNewActivity).toBe(true);
    expect(results[2]?.matchedSessionId).toBeNull();
  });

  it("performs zero DB upserts when all synced runs already exist unchanged", async () => {
    const existing = [
      {
        id: "existing-act-1",
        provider: "intervals_icu",
        external_id: "i838374:old-1",
        matched_session_id: "existing-other-sess",
        distance_m: 6_000,
        moving_time_s: 2_100,
        avg_hr: 146,
        elevation_m: 40,
        aerobic_decoupling_pct: 2.1,
      },
    ];
    const { supabase, stats } = createMockSupabase(existing);

    const results = await upsertActivitiesBatch({
      supabase,
      userId: "user-1",
      activities: [
        {
          provider: "intervals_icu",
          externalId: "i838374:old-1",
          startedAtIso: "2026-12-01T06:00:00Z",
          distanceM: 6_000,
          movingTimeS: 2_100,
          avgHr: 146,
          elevationM: 40,
          aerobicDecouplingPct: 2.1,
          isRunSport: true,
        },
      ],
    });

    const s = stats();
    expect(s.upsertCalls).toBe(0);
    expect(results).toHaveLength(1);
    expect(results[0]?.isNewActivity).toBe(false);
  });
});
