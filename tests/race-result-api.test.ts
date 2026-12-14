import { describe, expect, it, vi, beforeEach } from "vitest";
import { PATCH } from "@/app/api/progress/race-result/route";

const mockGetAuthenticatedUser = vi.fn();
const mockCreateClient = vi.fn();

vi.mock("@/lib/db/server", () => ({
  getAuthenticatedUser: () => mockGetAuthenticatedUser(),
  createClient: () => mockCreateClient(),
}));

function buildMockSupabase(activityRow: {
  id: string;
  provider: string;
  distance_m: number;
  moving_time_s: number;
  started_at: string;
  raw: Record<string, unknown>;
}) {
  const updatedPayloads: Array<Record<string, unknown>> = [];
  const insertedSnapshots: Array<Record<string, unknown>> = [];

  const client = {
    from(table: string) {
      if (table === "activities") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: activityRow,
                  error: null,
                }),
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            updatedPayloads.push(payload);
            return {
              eq: () => ({
                eq: async () => ({ error: null }),
              }),
            };
          },
        };
      }
      if (table === "fitness_snapshots") {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      weekly_km_4w: 30,
                      longest_run_m: 15_000,
                      hr_max: 192,
                      hr_rest: 52,
                      hr_zones: null,
                      hr_zones_source: "custom",
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
          insert: async (row: Record<string, unknown>) => {
            insertedSnapshots.push(row);
            return { error: null };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return { client, updatedPayloads, insertedSnapshots };
}

describe("PATCH /api/progress/race-result (Edit Race Details)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthenticatedUser.mockResolvedValue({ id: "user-123" });
  });

  it("allows editing all fields for a manual race entry and refreshes VDOT safely", async () => {
    const actId = "11111111-1111-4111-8111-111111111111";
    const { client, updatedPayloads, insertedSnapshots } = buildMockSupabase({
      id: actId,
      provider: "manual",
      distance_m: 10_000,
      moving_time_s: 3_600,
      started_at: "2026-10-01T06:00:00Z",
      raw: { is_race: true, race_name: "Lari 10K Lama", surface: "road" },
    });
    mockCreateClient.mockResolvedValue(client);

    const res = await PATCH(
      new Request("https://cadenza-run.vercel.app/api/progress/race-result", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityId: actId,
          isRace: true,
          raceName: "Jakarta Running Festival 10K",
          raceDate: "2026-10-18",
          distanceM: 10_000,
          timeS: 3_240,
          surface: "road",
          notes: "Cuaca cerah, ritme rapi.",
        }),
      }),
    );

    const json = (await res.json()) as { ok: boolean; message?: string };
    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(updatedPayloads).toHaveLength(1);
    expect(updatedPayloads[0]).toMatchObject({
      distance_m: 10_000,
      moving_time_s: 3_240,
      started_at: "2026-10-18T06:00:00Z",
      raw: {
        is_race: true,
        race_name: "Jakarta Running Festival 10K",
        surface: "road",
        notes: "Cuaca cerah, ritme rapi.",
      },
    });
    expect(insertedSnapshots).toHaveLength(1);
    expect(insertedSnapshots[0]?.hr_zones_source).toBe("custom");
  });

  it("edits only metadata for watch-synced activities without altering distance or time", async () => {
    const actId = "22222222-2222-4222-8222-222222222222";
    const { client, updatedPayloads, insertedSnapshots } = buildMockSupabase({
      id: actId,
      provider: "intervals_icu",
      distance_m: 21_150,
      moving_time_s: 9_802,
      started_at: "2026-05-30T22:00:00Z",
      raw: { is_race: true, source: "intervals_icu" },
    });
    mockCreateClient.mockResolvedValue(client);

    const res = await PATCH(
      new Request("https://cadenza-run.vercel.app/api/progress/race-result", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityId: actId,
          isRace: true,
          raceName: "Borobudur Half Marathon",
          surface: "road",
          distanceM: 5_000, // attempt to mutate watch distance must be ignored
          timeS: 1_500,
          notes: "Finis kuat meski lembap.",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(updatedPayloads).toHaveLength(1);
    expect(updatedPayloads[0]?.distance_m).toBeUndefined();
    expect(updatedPayloads[0]?.moving_time_s).toBeUndefined();
    expect(updatedPayloads[0]?.started_at).toBeUndefined();
    expect(updatedPayloads[0]?.raw).toMatchObject({
      source: "intervals_icu",
      is_race: true,
      race_name: "Borobudur Half Marathon",
      surface: "road",
      notes: "Finis kuat meski lembap.",
    });
    expect(insertedSnapshots).toHaveLength(0);
  });
});
