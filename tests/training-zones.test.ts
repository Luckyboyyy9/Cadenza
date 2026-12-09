import { describe, it, expect } from "vitest";
import {
  adjustPaceForTropicalWeather,
  applyTropicalPaceAdjustment,
  calculateVdot,
  computeHeartRateZones,
  deriveTrainingZonesFromVdot,
  estimateRealisticHrMax,
  formatPaceSecPerKm,
  getRpeFallbackZones,
  getSessionHeartRateTarget,
  mapWatchHrZonesToTrainingZones,
  predictRaceTimeRange,
  resolveTrainingZones,
  sanitizeObservedHeartRate,
  shouldSuggestZoneRecheck,
} from "@/lib/training/zones";

describe("Prompt 1.1 — /lib/training/zones.ts", () => {
  describe("calculateVdot & deriveTrainingZonesFromVdot", () => {
    it("computes accurate VDOT ~40 for a 50:00 10K runner", () => {
      const vdot = calculateVdot(10_000, 3000);
      expect(vdot).toBeGreaterThanOrEqual(39.5);
      expect(vdot).toBeLessThanOrEqual(40.5);
    });

    it("computes accurate VDOT ~50 for a 20:00 5K runner", () => {
      const vdot = calculateVdot(5_000, 1200);
      expect(vdot).toBeGreaterThanOrEqual(49.2);
      expect(vdot).toBeLessThanOrEqual(50.5);
    });

    it("orders all 5 training zones monotonically from slowest (easy) to fastest (repetition)", () => {
      const { zones } = deriveTrainingZonesFromVdot(45);
      expect(zones.easy.slowSecPerKm).toBeGreaterThan(zones.easy.fastSecPerKm);
      expect(zones.easy.fastSecPerKm).toBeGreaterThan(
        zones.marathon.slowSecPerKm,
      );
      expect(zones.marathon.fastSecPerKm).toBeGreaterThan(
        zones.threshold.slowSecPerKm,
      );
      expect(zones.threshold.fastSecPerKm).toBeGreaterThan(
        zones.interval.slowSecPerKm,
      );
      expect(zones.interval.fastSecPerKm).toBeGreaterThan(
        zones.repetition.slowSecPerKm,
      );
    });

    it("throws on invalid distance or non-positive time", () => {
      expect(() => calculateVdot(200, 60)).toThrow();
      expect(() => calculateVdot(5_000, 0)).toThrow();
    });
  });

  describe("resolveTrainingZones & RPE fallback", () => {
    it("uses VDOT when recentRace is provided", () => {
      const result = resolveTrainingZones({
        recentRace: { distanceM: 10_000, timeS: 3000 },
      });
      expect(result.source).toBe("vdot");
      expect(result.vdot).not.toBeNull();
    });

    it("applies conservative 3% buffer when estimating from goal targetTimeS", () => {
      const directVdot = calculateVdot(10_000, 3000);
      const fromTarget = resolveTrainingZones({
        goal: { distanceM: 10_000, targetTimeS: 3000 },
      });
      expect(fromTarget.source).toBe("target_estimate");
      expect(fromTarget.vdot!).toBeLessThan(directVdot);
    });

    it("falls back to RPE + Talk Test when no race or target time exists", () => {
      const fallback = resolveTrainingZones({});
      expect(fallback.source).toBe("rpe_fallback");
      expect(fallback.vdot).toBeNull();
      expect(fallback.zones.easy.targetRpe).toEqual([2, 4]);
      expect(getRpeFallbackZones().zones.threshold.targetRpe).toEqual([7, 7]);
    });
  });

  describe("predictRaceTimeRange (Riegel vs Vickers & Vertosick)", () => {
    it("uses standard Riegel (k = 1.06) up to Half Marathon and returns a range", () => {
      const pred = predictRaceTimeRange({
        knownDistanceM: 10_000,
        knownTimeS: 3000, // 50:00 10K
        targetDistanceM: 21_097,
      });
      expect(pred.model).toBe("riegel");
      expect(pred.exponentUsed).toBe(1.06);
      expect(pred.optimisticTimeS).toBeLessThan(pred.expectedTimeS);
      expect(pred.expectedTimeS).toBeLessThan(pred.conservativeTimeS);
      // 50:00 10K -> ~1:50:30 HM (6630s)
      expect(pred.expectedTimeS).toBeGreaterThan(6400);
      expect(pred.expectedTimeS).toBeLessThan(6900);
    });

    it("penalizes low-mileage recreational runners for Marathon predictions (Vickers & Vertosick)", () => {
      const highMileage = predictRaceTimeRange({
        knownDistanceM: 21_097,
        knownTimeS: 6600, // 1:50 HM
        targetDistanceM: 42_195,
        weeklyKm4w: 75,
      });
      const lowMileage = predictRaceTimeRange({
        knownDistanceM: 21_097,
        knownTimeS: 6600,
        targetDistanceM: 42_195,
        weeklyKm4w: 25,
      });

      expect(lowMileage.model).toBe("vickers_vertosick_adjusted");
      expect(lowMileage.exponentUsed).toBeGreaterThan(highMileage.exponentUsed);
      // Low mileage marathon projection should be meaningfully slower (> 5 min)
      expect(
        lowMileage.expectedTimeS - highMileage.expectedTimeS,
      ).toBeGreaterThan(300);
    });
  });

  describe("Tropical heat & humidity adjustment (Indonesia)", () => {
    it("requires no slowdown in cool highland weather (<= 100F combined)", () => {
      const cool = adjustPaceForTropicalWeather(10, 8);
      expect(cool.heatIndexSumF).toBeLessThanOrEqual(100);
      expect(cool.slowdownPctHigh).toBe(0);
      expect(cool.recommendedMode).toBe("pace");
    });

    it("flags RPE priority and 7-15% slowdown in humid Indonesian heat (30C, DP 25C)", () => {
      const humid = adjustPaceForTropicalWeather(30, 25);
      // 30C = 86F, 25C = 77F -> sum = 163F
      expect(humid.heatIndexSumF).toBeGreaterThanOrEqual(161);
      expect(humid.recommendedMode).toBe("rpe_priority");
      expect(humid.slowdownPctLow).toBeGreaterThanOrEqual(10);

      const { zones } = deriveTrainingZonesFromVdot(40);
      const adjustedAccl = applyTropicalPaceAdjustment(zones.threshold, humid, {
        acclimatized: true,
      });
      const adjustedUnaccl = applyTropicalPaceAdjustment(
        zones.threshold,
        humid,
        { acclimatized: false },
      );
      expect(adjustedAccl.fastSecPerKm).toBeGreaterThan(
        zones.threshold.fastSecPerKm,
      );
      expect(adjustedUnaccl.fastSecPerKm).toBeGreaterThan(
        adjustedAccl.fastSecPerKm,
      );
    });

    it("formats pace cleanly with or without unit", () => {
      expect(formatPaceSecPerKm(315)).toBe("5:15");
      expect(formatPaceSecPerKm(305, { includeUnit: true })).toBe("5:05 /km");
    });
  });

  describe("Heart Rate zones & personal easy pace calibration", () => {
    it("computes Karvonen HR zones with Zone 2 aerobic easy bounds", () => {
      const hr = computeHeartRateZones({ hrMax: 190, hrRest: 58 });
      expect(hr.zones.easy).toEqual({
        zoneNumber: 2,
        minBpm: 137,
        maxBpm: 153,
      });
      expect(hr.zones.marathon.zoneNumber).toBe(3);
      expect(hr.zones.threshold.zoneNumber).toBe(4);
      expect(hr.zones.interval.zoneNumber).toBe(5);
    });

    it("honors a runner's real 9:00/km easy pace instead of forcing faster VDOT easy pace", () => {
      const res = resolveTrainingZones({
        recentRace: { distanceM: 10_000, timeS: 3600 }, // 60:00 10K (~VDOT 32.5)
        hrMax: 190,
        hrRest: 58,
        easyPaceSecPerKm: 540, // 9:00/km real easy pace
        guidanceMode: "heart_rate",
      });

      expect(res.trainingMode).toBe("heart_rate");
      expect(res.easyPaceCalibrated).toBe(true);
      expect(res.zones.easy.fastSecPerKm).toBe(525); // 8:45/km
      expect(res.zones.easy.slowSecPerKm).toBe(570); // 9:30/km
      expect(res.zones.easy.targetHr).toEqual({
        zoneNumber: 2,
        minBpm: 137,
        maxBpm: 153,
      });
    });

    it("maps 5-zone Garmin/COROS and 7-zone Intervals.icu HR arrays cleanly to each user watch", () => {
      const garmin5 = mapWatchHrZonesToTrainingZones({
        hrZones: [120, 142, 158, 174, 192],
        maxHr: 192,
        restingHr: 52,
      });
      expect(garmin5.isWatchDerived).toBe(true);
      expect(garmin5.zones.easy).toEqual({
        zoneNumber: 2,
        minBpm: 121,
        maxBpm: 142,
      });
      expect(garmin5.zones.threshold).toEqual({
        zoneNumber: 4,
        minBpm: 159,
        maxBpm: 174,
      });

      const intervals7 = mapWatchHrZonesToTrainingZones({
        hrZones: [141, 150, 158, 167, 172, 177, 185],
        maxHr: 185,
        lthr: 168,
      });
      expect(intervals7.isWatchDerived).toBe(true);
      expect(intervals7.zones.easy).toEqual({
        zoneNumber: 2,
        minBpm: 142,
        maxBpm: 150,
      });
      expect(intervals7.zones.interval).toEqual({
        zoneNumber: 5,
        minBpm: 173,
        maxBpm: 185,
      });

      const resolved = resolveTrainingZones({
        customHrZones: garmin5.zones,
        hrZonesSource: "smartwatch_intervals",
      });
      expect(resolved.hrZonesSource).toBe("smartwatch_intervals");
      expect(getSessionHeartRateTarget("easy", resolved)).toEqual(
        garmin5.zones.easy,
      );
      expect(getSessionHeartRateTarget("tempo", resolved)).toEqual(
        garmin5.zones.threshold,
      );
    });

    it("ignores optical HR sensor spikes when estimating realistic HR max", () => {
      expect(sanitizeObservedHeartRate(245)).toBeNull();
      expect(sanitizeObservedHeartRate(40)).toBeNull();
      expect(sanitizeObservedHeartRate(165)).toBe(165);

      // Single outlier 212 bpm above 160-170 norm should fall back to p85 (170 + 18 = 188)
      expect(estimateRealisticHrMax([160, 164, 168, 170, 212, 248])).toBe(188);
    });

    it("suggests zone recheck after 8 weeks while keeping custom smartwatch zones protected", () => {
      const fresh = shouldSuggestZoneRecheck({
        latestCapturedAtIso: "2026-11-20T00:00:00Z",
        todayIso: "2026-12-09",
        hrZonesSource: "custom",
      });
      expect(fresh.shouldRecheck).toBe(false);

      const stale = shouldSuggestZoneRecheck({
        latestCapturedAtIso: "2026-10-01T00:00:00Z",
        todayIso: "2026-12-09",
        hrZonesSource: "custom",
      });
      expect(stale.shouldRecheck).toBe(true);
      expect(stale.message).toContain("kustom jam tanganmu tetap dijaga");
    });
  });
});
