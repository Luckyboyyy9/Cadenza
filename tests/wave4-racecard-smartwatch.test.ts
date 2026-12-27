import { describe, expect, it } from "vitest";
import { normalizeFitbitRunActivity } from "@/lib/integrations/fitbit/client";
import { validateIngestAntiReplayHeaders } from "@/lib/integrations/ingest-replay";
import { buildWatchEcosystemStatuses } from "@/lib/integrations/providers";
import type { RaceReportSummary } from "@/lib/training/progress-v5";
import {
  buildShareableRaceCardModel,
  DEFAULT_RACE_CARD_PRIVACY,
} from "@/lib/training/race-card";

const SAMPLE_RACE: RaceReportSummary = {
  activityId: "race-act-1",
  raceName: "Bandung Half Marathon",
  surface: "road",
  dateIso: "2026-12-12",
  distanceM: 21_100,
  distanceKm: 21.1,
  distanceLabel: "21K",
  officialTimeS: 7_320,
  officialTimeLabel: "2:02:00",
  paceLabel: "5:47 /km",
  avgHr: 174,
  elevationM: 185,
  notes: "Catatan rahasia perut kurang nyaman di km 16",
  predictedExpectedS: 7_350,
  predictedRangeLabel: "2:00:00 – 2:05:00",
  firstHalfPaceLabel: "5:45 /km",
  secondHalfPaceLabel: "5:49 /km",
  splitVerdict: "even",
  splitSummaryLabel: "Stabil",
  fiveKmSplits: [],
  hasLateHrDrift: false,
  nextBlockNote: "Fokus pemulihan bertahap",
  provider: "intervals_icu",
  isMainRace: true,
  deltaVsPreviousSec: -120,
  isPersonalBest: true,
};

describe("Wave 4 — FR-67 Shareable Race Card & FR-66 Smartwatch Ecosystem", () => {
  it("builds a privacy-safe 9:16 race card model omitting HR, GPS, and notes", () => {
    const model = buildShareableRaceCardModel(
      SAMPLE_RACE,
      DEFAULT_RACE_CARD_PRIVACY,
    );

    expect(model.aspectRatio).toBe("9:16");
    expect(model.widthPx).toBe(1080);
    expect(model.heightPx).toBe(1920);
    expect(model.eventTitle).toBe("Bandung Half Marathon");
    expect(model.dateLabel).toBe("12 Des 2026");
    expect(model.averagePaceLabel).toBe("5:47 /km");
    expect(model.isPersonalBest).toBe(true);
    expect(model.elevationLabel).toBeNull(); // hidden by default privacy settings

    const serialized = JSON.stringify(model);
    expect(serialized).not.toContain("174");
    expect(serialized).not.toContain("Catatan rahasia");
    expect(serialized).not.toContain("race-act-1");

    const hiddenAll = buildShareableRaceCardModel(SAMPLE_RACE, {
      themeVariant: "fajar_terang",
      showEventName: false,
      showDate: false,
      showPace: false,
      showPersonalBest: false,
      showElevation: false,
    });
    expect(hiddenAll.eventTitle).toBe("Lomba 21K");
    expect(hiddenAll.dateLabel).toBeNull();
    expect(hiddenAll.averagePaceLabel).toBeNull();
    expect(hiddenAll.isPersonalBest).toBe(false);
  });

  it("enforces anti-replay timestamp & nonce headers on smartwatch ingest", () => {
    const nowMs = 1_798_385_000_000;
    const nowSec = String(Math.floor(nowMs / 1000));

    // Legacy un-headered client still works when strictMode is false
    const legacy = validateIngestAntiReplayHeaders({
      timestampHeader: null,
      nonceHeader: null,
      nowMs,
      strictMode: false,
    });
    expect(legacy.ok).toBe(true);
    if (legacy.ok) expect(legacy.usedReplayHeaders).toBe(false);

    // Strict mode blocks missing anti-replay headers
    const strictMissing = validateIngestAntiReplayHeaders({
      timestampHeader: null,
      nonceHeader: null,
      nowMs,
      strictMode: true,
    });
    expect(strictMissing.ok).toBe(false);

    // Expired timestamp (>300s) is rejected
    const expired = validateIngestAntiReplayHeaders({
      timestampHeader: String(Math.floor(nowMs / 1000) - 600),
      nonceHeader: "nonce-unique-123456",
      nowMs,
    });
    expect(expired.ok).toBe(false);

    // Valid anti-replay headers return deterministic SHA-256 nonce hash
    const valid = validateIngestAntiReplayHeaders({
      timestampHeader: nowSec,
      nonceHeader: "ios-shortcut-uuid-00112233",
      nowMs,
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.usedReplayHeaders).toBe(true);
      expect(valid.nonceHash).toHaveLength(64);
    }
  });

  it("normalizes Fitbit running activities safely and drops non-running entries", () => {
    const nonRun = normalizeFitbitRunActivity({
      logId: 5511,
      activityName: "Yoga",
      activityTypeId: 52000,
      startTime: "2026-12-26T07:00:00.000Z",
      distance: 0,
      duration: 1800_000,
    });
    expect(nonRun).toBeNull();

    const validRun = normalizeFitbitRunActivity({
      logId: 992211,
      activityName: "Run",
      activityTypeId: 90009,
      startTime: "2026-12-26T06:00:00.000+07:00",
      distance: 6.21,
      distanceUnit: "Mile",
      activeDuration: 3180_000,
      averageHeartRate: 156,
      elevationGain: 45.4,
    });
    expect(validRun).not.toBeNull();
    expect(validRun?.provider).toBe("fitbit");
    expect(validRun?.externalId).toBe("992211");
    expect(validRun?.distanceM).toBe(9994);
    expect(validRun?.movingTimeS).toBe(3180);
    expect(validRun?.avgHr).toBe(156);
    expect(validRun?.elevationM).toBe(45);
  });

  it("reports honest partner API gating for Garmin/COROS and Fitbit feature flags", () => {
    const list = buildWatchEcosystemStatuses(
      {
        intervalsConnected: true,
        intervalsUpdatedAt: "2026-12-27T01:00:00.000Z",
        stravaConnected: false,
        stravaUpdatedAt: null,
        watchTokenConfigured: true,
        watchTokenUpdatedAt: "2026-12-20T01:00:00.000Z",
        fitbitConnected: false,
        fitbitUpdatedAt: null,
      },
      {
        stravaConfigured: false,
        fitbitConfigured: false,
      },
    );

    const byKey = new Map(list.map((p) => [p.key, p]));
    expect(byKey.get("file_import")?.availability).toBe("available");
    expect(byKey.get("intervals_icu")?.connected).toBe(true);
    expect(byKey.get("apple_health")?.connected).toBe(true);
    expect(byKey.get("fitbit")?.availability).toBe("gated");
    expect(byKey.get("garmin_official")?.availability).toBe(
      "pending_partner_approval",
    );
    expect(byKey.get("coros_official")?.availability).toBe(
      "pending_partner_approval",
    );
  });
});
