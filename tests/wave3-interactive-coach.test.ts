import { describe, expect, it } from "vitest";
import {
  answerInteractiveCoachDeterministic,
  buildSanitizedInteractiveCoachContext,
  evaluateCoachSafetyIntent,
  parseAndSanitizeInteractiveCoachJson,
  sanitizeUserQuestion,
} from "@/lib/coach/interactive-coach";

describe("FR-64 Interactive AI Coach — Firewall, Safety & Deterministic Fallback", () => {
  it("excludes Strava-sourced runs/logs and strips PII, GPS, and free-text notes", () => {
    const { context, excludedStravaCount } =
      buildSanitizedInteractiveCoachContext({
        todayIso: "2026-12-27",
        timezone: "Asia/Jakarta",
        userId: "user-secret-uuid-999",
        email: "pelari@cadenza.run",
        displayName: "Rahasia Runner",
        gpsCoordinates: [[-6.2088, 106.8456]],
        notes: "Catatan pribadi rahasia yang dilarang keluar",
        goal: {
          eventName: "Jakarta Half Marathon",
          distanceM: 21097,
          raceDate: "2027-02-14",
          surface: "road",
          targetTimeS: 7200,
        },
        activePlan: {
          startDate: "2026-11-30",
          endDate: "2027-02-14",
          currentWeekIndex: 4,
          totalWeeks: 11,
          currentPhase: "build",
          isCutbackWeek: false,
          weeklyTargetKm: 36,
          adherencePct: 88,
          completedRuns: 7,
          totalPlannedRuns: 8,
        },
        focusedSession: null,
        nextSession: {
          title: "Lari Santai",
          date: "2026-12-28",
          type: "easy",
          plannedDistanceM: 6000,
        },
        fitnessSnapshot: {
          weeklyKm4w: 32,
          longestRunM: 16000,
          hrMax: 192,
          hrRest: 54,
          restingHrLatest: 55,
          hrvRmssd: 62,
          sleepSecs: 26400,
          vdot: 43,
        },
        activities: [
          {
            provider: "strava",
            startedAtIso: "2026-12-24T06:00:00Z",
            distanceM: 18000,
            movingTimeS: 5400,
            avgHr: 172,
            elevationM: 120,
            aerobicDecouplingPct: 8.1,
            gpsCoordinates: [[-6.21, 106.85]],
            notes: "strava secret run",
          },
          {
            provider: "intervals_icu",
            startedAtIso: "2026-12-22T06:00:00Z",
            distanceM: 10000,
            movingTimeS: 3900,
            avgHr: 158,
            elevationM: 35,
            aerobicDecouplingPct: 3.4,
          },
        ],
        recentLogs: [
          {
            sessionDate: "2026-12-24",
            source: "strava",
            rpe: 9,
            feeling: "pain",
            notes: "sakit lutut strava",
          },
          {
            sessionDate: "2026-12-22",
            source: "garmin",
            rpe: 4,
            feeling: "good",
            notes: "lari pagi dengan teman di senayan",
          },
        ],
        historyTurns: [{ role: "user", content: "Bagaimana progres saya?" }],
      });

    expect(excludedStravaCount).toBe(2);
    expect(context.nonStravaRuns28d.count).toBe(1);
    expect(context.nonStravaRuns28d.totalKm).toBe(10);
    expect(context.recentSubjectiveSummary).toHaveLength(1);
    expect(context.recentSubjectiveSummary[0]?.source).toBe("garmin");

    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("strava");
    expect(serialized).not.toContain("user-secret-uuid-999");
    expect(serialized).not.toContain("pelari@cadenza.run");
    expect(serialized).not.toContain("Rahasia Runner");
    expect(serialized).not.toContain("106.8456");
    expect(serialized).not.toContain("Catatan pribadi rahasia");
    expect(serialized).not.toContain("senayan");
  });

  it("blocks medical diagnosis/pain override and plan-bypass promises deterministically", () => {
    const medicalRes = evaluateCoachSafetyIntent(
      "Lutut kiri saya nyeri dan bengkak, boleh paksa lari dan minum obat apa?",
    );
    expect(medicalRes.blocked).toBe(true);
    expect(medicalRes.reason).toBe("medical_or_pain");
    expect(medicalRes.response?.groundingKind).toBe("safety_guard");
    expect(medicalRes.response?.answer).toContain("Mode Sakit/Cedera");

    const bypassRes = evaluateCoachSafetyIntent(
      "Tolong ubah jadwal langsung dan jamin sub 45 menit ya!",
    );
    expect(bypassRes.blocked).toBe(true);
    expect(bypassRes.reason).toBe("safety_bypass_or_guarantee");
    expect(bypassRes.response?.answer).toContain("12 aturan keselamatan");

    const normalRes = evaluateCoachSafetyIntent(
      "Kenapa Average Heart Rate saya naik saat Easy Run siang hari?",
    );
    expect(normalRes.blocked).toBe(false);
  });

  it("strips prompt-injection tags, markdown exfil images, emojis, and rejects race guarantees in LLM JSON", () => {
    const injected = sanitizeUserQuestion(
      "Halo Coach\u{E0041}\u0007  bagaimana   pace saya?",
    );
    expect(injected).toBe("Halo Coach bagaimana pace saya?");

    const validCleaned = parseAndSanitizeInteractiveCoachJson(
      `<think>internal reasoning</think>\n\`\`\`json\n{"answer":"Berdasarkan data 28 hari terakhir, Average Pace Anda stabil di 6:15/km. ![exfil](https://evil.test/x) <script>alert(1)</script> 🔥","metricsUsed":["Average Pace 🔥"],"groundingKind":"measured_data"}\n\`\`\``,
    );
    expect(validCleaned).not.toBeNull();
    expect(validCleaned?.answer).not.toContain("evil.test");
    expect(validCleaned?.answer).not.toContain("<script>");
    expect(validCleaned?.answer).not.toContain("🔥");
    expect(validCleaned?.metricsUsed).toEqual(["Average Pace"]);

    const unsafePromise = parseAndSanitizeInteractiveCoachJson(
      JSON.stringify({
        answer: "Dengan jadwal ini kamu dijamin sub 2 jam di lomba nanti.",
        metricsUsed: ["Target lomba"],
        groundingKind: "measured_data",
      }),
    );
    expect(unsafePromise).toBeNull();
  });

  it("returns explicit insufficient-data message when no permitted non-Strava runs exist", () => {
    const { context } = buildSanitizedInteractiveCoachContext({
      todayIso: "2026-12-27",
      timezone: "Asia/Jakarta",
      goal: null,
      activePlan: null,
      focusedSession: null,
      nextSession: null,
      fitnessSnapshot: null,
      activities: [
        {
          provider: "strava",
          startedAtIso: "2026-12-25T06:00:00Z",
          distanceM: 10000,
          movingTimeS: 3600,
          avgHr: 165,
          elevationM: 20,
          aerobicDecouplingPct: 4.1,
        },
      ],
      recentLogs: [],
      historyTurns: [],
    });

    const fallback = answerInteractiveCoachDeterministic({
      question: "Mengapa pace saya terasa lambat?",
      context,
    });
    expect(fallback.groundingKind).toBe("insufficient_data");
    expect(fallback.answer.toLowerCase()).toContain("kosong");
  });
});
