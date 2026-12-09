import { describe, expect, it } from "vitest";
import {
  buildCoachBubbleLines,
  buildMonthGrid,
  buildTodayDashboard,
  computeCadenzaLevel,
  computeSafeWeeklyStreak,
  type DbPlanWeekRow,
  type DbSessionRow,
} from "@/lib/training/dashboard";

const sampleWeeks: DbPlanWeekRow[] = [
  { id: "w1", weekIndex: 1, phase: "base", targetKm: 18, isCutback: false },
  { id: "w2", weekIndex: 2, phase: "base", targetKm: 13.5, isCutback: true },
  { id: "w3", weekIndex: 3, phase: "build", targetKm: 20, isCutback: false },
];

const sampleSessions: DbSessionRow[] = [
  {
    id: "s1",
    planWeekId: "w1",
    date: "2026-11-23",
    type: "easy",
    title: "Easy Run",
    purpose: "Fondasi aerobik",
    plannedDistanceM: 6000,
    plannedDurationS: 2200,
    structure: [],
    targetPaceLowS: 360,
    targetPaceHighS: 400,
    targetRpe: 3,
    status: "completed",
    movedFrom: null,
  },
  {
    id: "s2",
    planWeekId: "w1",
    date: "2026-11-26",
    type: "long_run",
    title: "Long Run",
    purpose: "Ketahanan",
    plannedDistanceM: 12000,
    plannedDurationS: 4400,
    structure: [],
    targetPaceLowS: 370,
    targetPaceHighS: 410,
    targetRpe: 4,
    status: "completed",
    movedFrom: null,
  },
  {
    id: "s3",
    planWeekId: "w2",
    date: "2026-12-01",
    type: "easy",
    title: "Cutback Easy",
    purpose: "Pemulihan",
    plannedDistanceM: 5000,
    plannedDurationS: 1800,
    structure: [],
    targetPaceLowS: 360,
    targetPaceHighS: 400,
    targetRpe: 3,
    status: "completed",
    movedFrom: null,
  },
  {
    id: "s4",
    planWeekId: "w3",
    date: "2026-12-09",
    type: "tempo",
    title: "Cruise Tempo",
    purpose: "Ambang laktat",
    plannedDistanceM: 8000,
    plannedDurationS: 2700,
    structure: [],
    targetPaceLowS: 310,
    targetPaceHighS: 330,
    targetRpe: 7,
    status: "scheduled",
    movedFrom: null,
  },
];

describe("dashboard logic", () => {
  it("preserves weekly streak across cutback weeks and updates current active week", () => {
    const streak = computeSafeWeeklyStreak({
      weeks: sampleWeeks,
      sessions: sampleSessions,
      todayIso: "2026-12-09",
    });
    expect(streak).toBe(2);

    const streakWithCurrentDone = computeSafeWeeklyStreak({
      weeks: sampleWeeks,
      sessions: sampleSessions.map((s) =>
        s.id === "s4" ? { ...s, status: "completed" } : s,
      ),
      todayIso: "2026-12-09",
    });
    expect(streakWithCurrentDone).toBe(3);
  });

  it("computes Cadenza Level from planned completions without rewarding extra mileage", () => {
    const level = computeCadenzaLevel({
      sessions: sampleSessions,
      logs: [
        {
          sessionId: "s1",
          actualDistanceM: 25_000, // unplanned over-distance should not multiply XP
          actualDurationS: 7200,
          rpe: 5,
          feeling: "good",
        },
      ],
    });
    expect(level.levelName).toBe("Warm-up");
    expect(level.xp).toBe(3 * 25 + 10);
  });

  it("builds Today dashboard with todaySession, 7-day WeekStrip, and race countdown", () => {
    const dash = buildTodayDashboard({
      weeks: sampleWeeks,
      sessions: sampleSessions,
      logs: [],
      raceDate: "2026-12-20",
      todayIso: "2026-12-09",
    });

    expect(dash.todaySession?.id).toBe("s4");
    expect(dash.weekStrip).toHaveLength(7);
    expect(dash.weekStrip.filter((d) => d.isToday)).toHaveLength(1);
    expect(dash.raceDaysRemaining).toBe(11);
    expect(dash.coachMessages.length).toBeLessThanOrEqual(3);
  });

  it("switches to pain safety coaching when a recent log reports pain", () => {
    const lines = buildCoachBubbleLines({
      todaySession: sampleSessions[3],
      recentLogs: [
        {
          sessionId: "s3",
          actualDistanceM: 5000,
          actualDurationS: 1800,
          rpe: 8,
          feeling: "pain",
        },
      ],
      weekCompletedKm: 5,
      weekTargetKm: 20,
    });
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.join(" ").toLowerCase()).toContain("nyeri");
  });

  it("builds 42-cell Monday-first month calendar grid mapping sessions accurately", () => {
    const cells = buildMonthGrid({
      year: 2026,
      monthIndex0: 11, // December
      todayIso: "2026-12-09",
      sessions: sampleSessions,
    });
    expect(cells).toHaveLength(42);
    const dec9 = cells.find((c) => c.date === "2026-12-09");
    expect(dec9?.isToday).toBe(true);
    expect(dec9?.sessions[0]?.id).toBe("s4");
  });
});
