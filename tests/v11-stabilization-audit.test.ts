import { describe, expect, it } from "vitest";
import { evaluateCoachSafetyIntent } from "@/lib/coach/interactive-coach";
import { formatPaceSecPerKmId } from "@/lib/training/progress";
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
});
