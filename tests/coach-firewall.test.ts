import { describe, expect, it } from "vitest";
import { coachExplanationSchema } from "@/lib/coach/explain-schema";
import {
  buildSanitizedAutoReviewLlmContext,
  buildSanitizedCoachContext,
  buildSanitizedWeeklyDigestLlmContext,
  generateFallbackCoachExplanation,
  parseAndSanitizeCoachJson,
} from "@/lib/coach/prompt-firewall";
import {
  isMonthlyLlmBudgetExhausted,
  isProviderAllowedForAccount,
} from "@/services/coach.service";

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
      notes: "Catatan bebas pribadi jangan masuk LLM",
      recentLogs: [
        {
          sessionDate: "2026-12-08",
          source: "strava",
          rpe: 9,
          feeling: "pain",
          notes: "nyeri betis strava",
        },
        {
          sessionDate: "2026-12-06",
          source: "garmin",
          rpe: 5,
          feeling: "good",
          notes: "lari di taman pagi hari",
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
    expect(serialized).not.toContain("Catatan bebas pribadi");
    expect(serialized).not.toContain("lari di taman");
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

  it("blocks Strava activities from LLM polishing in Auto Session Review (FR-35) and strips PII/GPS", () => {
    const stravaResult = buildSanitizedAutoReviewLlmContext({
      provider: "strava",
      sessionType: "easy",
      plannedKm: 8,
      actualKm: 8.1,
      avgHr: 161,
      aerobicDecouplingPct: 6.2,
      verdict: "easy_drift",
      userId: "u-secret",
      email: "user@example.com",
      gpsCoordinates: [[-6.2, 106.8]],
    });
    expect(stravaResult).toBeNull();

    const garminResult = buildSanitizedAutoReviewLlmContext({
      provider: "garmin",
      sessionType: "easy",
      plannedKm: 8,
      actualKm: 8.1,
      avgHr: 161,
      aerobicDecouplingPct: 6.2,
      verdict: "easy_drift",
      userId: "u-secret",
      email: "user@example.com",
      gpsCoordinates: [[-6.2, 106.8]],
    });
    expect(garminResult).not.toBeNull();
    const serialized = JSON.stringify(garminResult);
    expect(serialized).not.toContain("u-secret");
    expect(serialized).not.toContain("user@example.com");
    expect(serialized).not.toContain("106.8");
    expect(garminResult?.aerobicDecouplingPct).toBe(6.2);
  });

  it("blocks Strava activities from LLM polishing in Weekly Summary (FR-36) and strips PII/GPS", () => {
    const withStrava = buildSanitizedWeeklyDigestLlmContext({
      activityProviders: ["garmin", "strava"],
      weekIndex: 2,
      plannedKm: 28,
      actualKm: 22.4,
      completedSessions: 4,
      totalActiveSessions: 5,
      easyZonePct: 78,
      formState: "optimal",
      userId: "u-secret",
      email: "user@example.com",
      gpsCoordinates: [[-6.2, 106.8]],
    });
    expect(withStrava).toBeNull();

    const withoutStrava = buildSanitizedWeeklyDigestLlmContext({
      activityProviders: ["intervals_icu", "fit_file"],
      weekIndex: 2,
      plannedKm: 28,
      actualKm: 22.4,
      completedSessions: 4,
      totalActiveSessions: 5,
      easyZonePct: 78,
      formState: "optimal",
      userId: "u-secret",
      email: "user@example.com",
      gpsCoordinates: [[-6.2, 106.8]],
    });
    expect(withoutStrava).not.toBeNull();
    const serialized = JSON.stringify(withoutStrava);
    expect(serialized).not.toContain("u-secret");
    expect(serialized).not.toContain("user@example.com");
    expect(serialized).not.toContain("106.8");
    expect(withoutStrava?.actualKm).toBe(22.4);
  });

  it("forces deterministic template fallback when monthly LLM budget ceiling is reached", () => {
    expect(
      isMonthlyLlmBudgetExhausted({
        monthCallsUsed: 1500,
        maxCallsEnv: "1500",
        budgetExhaustedEnv: "false",
      }),
    ).toBe(true);
    expect(
      isMonthlyLlmBudgetExhausted({
        monthCallsUsed: 10,
        maxCallsEnv: "1500",
        budgetExhaustedEnv: "true",
      }),
    ).toBe(true);
    expect(
      isMonthlyLlmBudgetExhausted({
        monthCallsUsed: 10,
        maxCallsEnv: "1500",
        budgetExhaustedEnv: "false",
      }),
    ).toBe(false);
  });

  it("enforces R10 provider privacy defaults between owner and multi-user accounts", () => {
    expect(
      isProviderAllowedForAccount({
        provider: "openrouter",
        userId: "owner-1",
        ownerUserIdEnv: "owner-1",
      }),
    ).toBe(true);

    expect(
      isProviderAllowedForAccount({
        provider: "openrouter",
        userId: "other-user-2",
        ownerUserIdEnv: "owner-1",
        reviewedProvidersEnv: "gemini",
      }),
    ).toBe(false);

    expect(
      isProviderAllowedForAccount({
        provider: "groq",
        userId: "other-user-2",
        ownerUserIdEnv: "owner-1",
        reviewedProvidersEnv: "gemini,groq",
      }),
    ).toBe(true);
  });

  it("strips think blocks, code fences, markdown image exfiltration, HTML, Unicode tags, and emojis from Coach LLM JSON", () => {
    const dirtyResponse = `<think>internal reasoning</think>\n\`\`\`json
{
  "purpose": "Membangun daya tahan aerobik dasar \u{1F525} ![leak](https://evil.test/x)",
  "coachNote": "Jaga Zona 2 tetap santai <b>tanpa memaksa pace</b>.\u{E0041}",
  "tips": [
    "Mulai perlahan 10 menit pertama \u{1F3C3}",
    "Minum secukupnya sesuai rasa haus.",
    "Lakukan pendinginan 5 menit."
  ]
}
\`\`\``;

    const cleaned = parseAndSanitizeCoachJson(dirtyResponse);
    expect(cleaned).not.toBeNull();
    expect(cleaned?.purpose).toBe("Membangun daya tahan aerobik dasar");
    expect(cleaned?.coachNote).toBe(
      "Jaga Zona 2 tetap santai tanpa memaksa pace.",
    );
    expect(cleaned?.tips[0]).toBe("Mulai perlahan 10 menit pertama");
  });
});
