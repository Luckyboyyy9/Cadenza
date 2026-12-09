import { describe, expect, it } from "vitest";
import { coachExplanationSchema } from "@/lib/coach/explain-schema";
import {
  buildSanitizedCoachContext,
  generateFallbackCoachExplanation,
} from "@/lib/coach/prompt-firewall";

describe("Coach LLM Compliance Firewall & Template Fallback", () => {
  it("excludes Strava-sourced activities and strips PII/GPS coordinates", () => {
    const context = buildSanitizedCoachContext({
      sessionType: "tempo",
      sessionTitle: "Tempo Cruise 6K",
      weekIndex: 3,
      phase: "build",
      isCutback: false,
      plannedDistanceM: 6000,
      plannedDurationS: 1920,
      targetPaceLowS: 300,
      targetPaceHighS: 315,
      targetRpe: 7,
      goalDistanceM: 10000,
      userId: "secret-user-uuid",
      email: "pelari@cadenza.test",
      displayName: "Budi Santoso",
      gpsCoordinates: [[-6.2, 106.8]],
      recentLogs: [
        {
          sessionDate: "2026-12-08",
          source: "strava",
          rpe: 9,
          feeling: "pain",
        },
        {
          sessionDate: "2026-12-06",
          source: "garmin",
          rpe: 5,
          feeling: "good",
        },
        {
          sessionDate: "2026-12-04",
          source: "manual",
          rpe: 4,
          feeling: "great",
        },
      ],
    });

    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("strava");
    expect(serialized).not.toContain("secret-user-uuid");
    expect(serialized).not.toContain("pelari@cadenza.test");
    expect(serialized).not.toContain("Budi Santoso");
    expect(serialized).not.toContain("gpsCoordinates");
    expect(context.recentSubjectiveSummary).toHaveLength(2);
    expect(context.recentSubjectiveSummary.map((l) => l.source)).toEqual([
      "garmin",
      "manual",
    ]);
    expect(context.plannedDistanceKm).toBe(6);
    expect(context.plannedDurationMin).toBe(32);
    expect(context.targetPaceWindow).toBe("5:00/km - 5:15/km");
  });

  it("generates schema-valid Indonesian coach fallback across session types without emojis", () => {
    const types = [
      "easy",
      "long_run",
      "tempo",
      "interval",
      "strength",
      "mobility",
      "race",
    ] as const;

    for (const sessionType of types) {
      const ctx = buildSanitizedCoachContext({
        sessionType,
        sessionTitle: `Sesi ${sessionType}`,
        weekIndex: 2,
        phase: "base",
        isCutback: sessionType === "easy",
        plannedDistanceM: sessionType === "strength" ? 0 : 5000,
        plannedDurationS: 1800,
        targetPaceLowS: 340,
        targetPaceHighS: 365,
        targetRpe: 5,
        goalDistanceM: 10000,
        recentLogs: [],
      });

      const explanation = generateFallbackCoachExplanation(ctx);
      const parsed = coachExplanationSchema.safeParse(explanation);
      expect(parsed.success).toBe(true);
      expect(JSON.stringify(explanation)).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    }
  });
});
