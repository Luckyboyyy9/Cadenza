import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import type { OnboardingPayload } from "@/lib/training/onboarding-schema";
import {
  getTodayIsoInTimezone,
  persistOnboardingPlan,
} from "@/services/onboarding.service";

interface TableCallRecord {
  table: string;
  op: "upsert" | "insert" | "update";
  rowCount: number;
}

function createFakeSupabaseClient(records: TableCallRecord[]) {
  const from = (table: string) => {
    if (table === "profiles") {
      return {
        upsert: async () => {
          records.push({ table, op: "upsert", rowCount: 1 });
          return { error: null };
        },
      };
    }

    if (table === "plans") {
      return {
        update: () => ({
          eq: () => ({
            eq: async () => {
              records.push({ table, op: "update", rowCount: 1 });
              return { error: null };
            },
          }),
        }),
        select: () => ({
          eq: () => ({
            order: () => ({
              limit: async () => ({
                data: [{ version: 2 }],
                error: null,
              }),
            }),
          }),
        }),
        insert: () => ({
          select: () => ({
            single: async () => {
              records.push({ table, op: "insert", rowCount: 1 });
              return { data: { id: "plan-uuid-1" }, error: null };
            },
          }),
        }),
      };
    }

    if (table === "goals") {
      return {
        update: () => ({
          eq: () => ({
            eq: async () => {
              records.push({ table, op: "update", rowCount: 1 });
              return { error: null };
            },
          }),
        }),
        insert: () => ({
          select: () => ({
            single: async () => {
              records.push({ table, op: "insert", rowCount: 1 });
              return { data: { id: "goal-uuid-1" }, error: null };
            },
          }),
        }),
      };
    }

    if (table === "fitness_snapshots") {
      return {
        insert: async () => {
          records.push({ table, op: "insert", rowCount: 1 });
          return { error: null };
        },
      };
    }

    if (table === "availability") {
      return {
        upsert: async () => {
          records.push({ table, op: "upsert", rowCount: 1 });
          return { error: null };
        },
      };
    }

    if (table === "plan_weeks") {
      return {
        insert: (rows: Array<{ week_index: number }>) => ({
          select: async () => {
            records.push({ table, op: "insert", rowCount: rows.length });
            return {
              data: rows.map((r) => ({
                id: `week-uuid-${r.week_index}`,
                week_index: r.week_index,
              })),
              error: null,
            };
          },
        }),
      };
    }

    if (table === "sessions") {
      return {
        insert: async (rows: unknown[]) => {
          records.push({ table, op: "insert", rowCount: rows.length });
          return { error: null };
        },
      };
    }

    throw new Error(`Unexpected table access: ${table}`);
  };

  return { from } as unknown as SupabaseClient<Database>;
}

describe("onboarding.service", () => {
  it("formats Jakarta ISO date consistently", () => {
    const iso = getTodayIsoInTimezone(
      "Asia/Jakarta",
      new Date("2026-12-09T03:00:00Z"),
    );
    expect(iso).toBe("2026-12-09");
  });

  it("persists goal, fitness, availability, plan, weeks, and sessions cleanly", async () => {
    const records: TableCallRecord[] = [];
    const fakeSupabase = createFakeSupabaseClient(records);

    const payload: OnboardingPayload = {
      distancePreset: "5k",
      customDistanceKm: 5,
      hasRaceDate: false,
      blockWeeks: 8,
      hasTargetTime: false,
      fitnessPreset: "beginner",
      weeklyKm4w: 10,
      longestRunKm: 4,
      hasRecentRace: false,
      recentRacePreset: "5k",
      daysAvailable: [1, 3, 5, 0],
      longRunDay: 0,
      weekdayMaxMinutes: 60,
      runsPerWeek: 3,
      includeStrength: true,
      includeMobility: true,
      riskTolerance: "normal",
      parqAnswers: {
        chestPain: false,
        dizziness: false,
        jointPain: false,
        medicalCondition: false,
      },
      disclaimerAccepted: true,
    };

    const result = await persistOnboardingPlan({
      supabase: fakeSupabase,
      userId: "user-uuid-123",
      payload,
      todayIso: "2026-12-09",
    });

    expect(result.goalId).toBe("goal-uuid-1");
    expect(result.planId).toBe("plan-uuid-1");
    expect(result.summary.totalWeeks).toBe(8);

    const weekInsert = records.find(
      (r) => r.table === "plan_weeks" && r.op === "insert",
    );
    expect(weekInsert?.rowCount).toBe(8);

    const sessionInserts = records.filter(
      (r) => r.table === "sessions" && r.op === "insert",
    );
    const totalSessions = sessionInserts.reduce(
      (sum, r) => sum + r.rowCount,
      0,
    );
    expect(totalSessions).toBeGreaterThanOrEqual(24);
  });
});
