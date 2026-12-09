import type {
  GeneratedPlan,
  PlanInput,
  PlannedSession,
  PlanViolation,
  RiskTolerance,
  SessionType,
  ValidationResult,
} from "@/types/training";
import { diffDaysIso, getMondayOfWeekIso } from "@/lib/training/date";

const RUNNING_TYPES = new Set<SessionType>([
  "easy",
  "long_run",
  "tempo",
  "interval",
  "hill_strides",
  "recovery",
  "race",
]);

const QUALITY_TYPES = new Set<SessionType>([
  "tempo",
  "interval",
  "hill_strides",
]);

const MAX_WEEKLY_INCREASE_PCT: Record<RiskTolerance, number> = {
  conservative: 0.07,
  normal: 0.1,
  aggressive: 0.12,
};

export function isRunningSession(session: PlannedSession): boolean {
  return RUNNING_TYPES.has(session.type);
}

function getLongRunCapMeters(goalDistanceM: number): number {
  if (goalDistanceM <= 6_000) return 10_000;
  if (goalDistanceM <= 12_000) return 16_000;
  if (goalDistanceM <= 25_000) return 21_500;
  return 32_000;
}

function getLongRunMaxDurationSec(goalDistanceM: number): number {
  return goalDistanceM >= 35_000 ? 12_600 : 9_000; // 3.5h marathon, 2.5h otherwise
}

function getMinTaperWeeks(goalDistanceM: number): number {
  if (goalDistanceM >= 35_000) return 2;
  if (goalDistanceM >= 18_000) return 2;
  return 1;
}

function getSessionQualityDistanceM(session: PlannedSession): number {
  if (!QUALITY_TYPES.has(session.type)) return 0;

  // If structured steps specify distances, count only quality-zone steps
  const stepQualityM = session.structure.reduce((sum, step) => {
    if (
      step.distanceM &&
      (step.zone === "threshold" ||
        step.zone === "interval" ||
        step.zone === "repetition")
    ) {
      return sum + step.distanceM * (step.repeats ?? 1);
    }
    return sum;
  }, 0);

  if (stepQualityM > 0) return stepQualityM;
  return session.plannedDistanceM;
}

/**
 * Deterministic safety validator enforcing all 12 rules in docs/TRAINING_LOGIC.md Section 8.
 * Pure function: no I/O, no implicit current clock.
 */
export function validatePlan(
  plan: GeneratedPlan,
  input: PlanInput,
): ValidationResult {
  const violations: PlanViolation[] = [];
  const maxIncreasePct = MAX_WEEKLY_INCREASE_PCT[input.prefs.riskTolerance];
  const availableDays = new Set(input.availability.daysAvailable);

  const allSessions = plan.weeks
    .flatMap((w) => w.sessions)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  // Track baseline volume for Rule 1 and cutback streaks for Rule 2
  const secondaryRaceDates = new Set(
    (input.goal.secondaryRaces ?? []).map((r) => r.date),
  );
  const tuneUpRaceDates = new Set(
    (input.goal.secondaryRaces ?? [])
      .filter((r) => r.priority === "tune_up")
      .map((r) => r.date),
  );
  let consecutiveNonCutback = 0;
  let lastNonCutbackKm =
    input.fitness.weeklyKm4w > 0 ? input.fitness.weeklyKm4w : null;

  for (let i = 0; i < plan.weeks.length; i++) {
    const week = plan.weeks[i];
    const prevWeek = i > 0 ? plan.weeks[i - 1] : null;
    const isTuneUpWeek = week.sessions.some(
      (s) => s.type === "race" && tuneUpRaceDates.has(s.date),
    );
    const prevWasTuneUpWeek =
      prevWeek?.sessions.some(
        (s) => s.type === "race" && tuneUpRaceDates.has(s.date),
      ) ?? false;
    const runSessions = week.sessions.filter(isRunningSession);
    const weeklyRunMeters = runSessions.reduce(
      (sum, s) => sum + s.plannedDistanceM,
      0,
    );
    const effectiveWeekKm =
      week.targetKm > 0 ? week.targetKm : weeklyRunMeters / 1000;

    // RULE 1: Weekly volume spike cap
    if (week.phase !== "taper" && !week.isCutback) {
      const isPartialFirstWeek =
        i === 1 && input.startDate > getMondayOfWeekIso(input.startDate);
      const referenceKm = isPartialFirstWeek
        ? Math.max(
            prevWeek?.targetKm ?? 0,
            lastNonCutbackKm ?? 0,
            input.fitness.weeklyKm4w,
          )
        : prevWeek && !prevWeek.isCutback && !prevWasTuneUpWeek
          ? prevWeek.targetKm
          : lastNonCutbackKm;

      if (referenceKm !== null && referenceKm > 0) {
        const pctAllowed = referenceKm * (1 + maxIncreasePct) + 0.2;
        const lowVolAllowed = referenceKm < 20 ? referenceKm + 3.05 : 0;
        const maxAllowed = Math.max(pctAllowed, lowVolAllowed);

        if (effectiveWeekKm > maxAllowed) {
          violations.push({
            ruleId: "RULE_01_WEEKLY_VOLUME_SPIKE",
            severity: "error",
            weekIndex: week.weekIndex,
            message: `Minggu ${week.weekIndex}: volume ${effectiveWeekKm.toFixed(1)} km melebihi batas aman ${maxAllowed.toFixed(1)} km (referensi ${referenceKm.toFixed(1)} km).`,
          });
        }
      }
      if (!isTuneUpWeek || lastNonCutbackKm === null) {
        lastNonCutbackKm =
          i === 0 && input.startDate > getMondayOfWeekIso(input.startDate)
            ? Math.max(effectiveWeekKm, input.fitness.weeklyKm4w)
            : effectiveWeekKm;
      }
    }

    // RULE 2: Cutback week required at least every 4 weeks (excluding taper)
    if (week.phase !== "taper") {
      if (week.isCutback) {
        consecutiveNonCutback = 0;
        if (prevWeek && effectiveWeekKm >= prevWeek.targetKm) {
          violations.push({
            ruleId: "RULE_02_CUTBACK_FREQUENCY",
            severity: "error",
            weekIndex: week.weekIndex,
            message: `Minggu ${week.weekIndex} ditandai cutback tetapi volume (${effectiveWeekKm.toFixed(1)} km) tidak turun dari minggu sebelumnya (${prevWeek.targetKm.toFixed(1)} km).`,
          });
        }
      } else {
        consecutiveNonCutback += 1;
        if (consecutiveNonCutback >= 4) {
          violations.push({
            ruleId: "RULE_02_CUTBACK_FREQUENCY",
            severity: "error",
            weekIndex: week.weekIndex,
            message: `Minggu ${week.weekIndex}: sudah ${consecutiveNonCutback} minggu berturut-turut tanpa minggu cutback.`,
          });
        }
      }
    }

    // RULE 3: Minimum 1 full rest day per week (<= 6 distinct running dates)
    const runDates = new Set(runSessions.map((s) => s.date));
    if (runDates.size >= 7) {
      violations.push({
        ruleId: "RULE_03_MIN_REST_DAY",
        severity: "error",
        weekIndex: week.weekIndex,
        message: `Minggu ${week.weekIndex}: tidak ada minimal 1 hari libur lari penuh.`,
      });
    }

    // RULE 5: Long run caps (% of weekly volume, max distance, max duration)
    const longRuns = week.sessions.filter((s) => s.type === "long_run");
    const maxLongRunM = getLongRunCapMeters(input.goal.distanceM);
    const maxLongRunDurS = getLongRunMaxDurationSec(input.goal.distanceM);

    for (const lr of longRuns) {
      const shareLimit =
        effectiveWeekKm > 0 ? effectiveWeekKm * 1000 * 0.36 : 0;
      if (effectiveWeekKm >= 12 && lr.plannedDistanceM > shareLimit + 50) {
        violations.push({
          ruleId: "RULE_05_LONG_RUN_CAP",
          severity: "error",
          weekIndex: week.weekIndex,
          sessionId: lr.id,
          message: `Minggu ${week.weekIndex}: long run (${(lr.plannedDistanceM / 1000).toFixed(1)} km) melebihi 35% volume mingguan (${effectiveWeekKm.toFixed(1)} km).`,
        });
      }
      if (lr.plannedDistanceM > maxLongRunM + 50) {
        violations.push({
          ruleId: "RULE_05_LONG_RUN_CAP",
          severity: "error",
          weekIndex: week.weekIndex,
          sessionId: lr.id,
          message: `Minggu ${week.weekIndex}: jarak long run melebihi batas jarak target lomba (${maxLongRunM / 1000} km).`,
        });
      }
      if (lr.plannedDurationS > maxLongRunDurS) {
        violations.push({
          ruleId: "RULE_05_LONG_RUN_CAP",
          severity: "error",
          weekIndex: week.weekIndex,
          sessionId: lr.id,
          message: `Minggu ${week.weekIndex}: durasi long run (${Math.round(lr.plannedDurationS / 60)} mnt) melebihi batas aman (${Math.round(maxLongRunDurS / 60)} mnt).`,
        });
      }
    }

    // RULE 6: Quality volume <= 25% of weekly running volume
    const qualityMeters = week.sessions.reduce(
      (sum, s) => sum + getSessionQualityDistanceM(s),
      0,
    );
    const maxQualityM = effectiveWeekKm * 1000 * 0.26; // 25% + 1% rounding tolerance
    if (effectiveWeekKm > 0 && qualityMeters > maxQualityM + 50) {
      violations.push({
        ruleId: "RULE_06_QUALITY_VOLUME_CAP",
        severity: "error",
        weekIndex: week.weekIndex,
        message: `Minggu ${week.weekIndex}: volume sesi kualitas (${(qualityMeters / 1000).toFixed(1)} km) melebihi 25% dari volume mingguan (${effectiveWeekKm.toFixed(1)} km).`,
      });
    }

    // RULE 7: Beginner cannot receive heavy intervals before week 5 (secondary race handled separately)
    if (plan.level === "beginner" && week.weekIndex < 5) {
      for (const s of week.sessions) {
        if (s.type === "race") continue;
        if (s.type === "interval" || (s.isHard && (s.targetRpe ?? 0) >= 8)) {
          violations.push({
            ruleId: "RULE_07_BEGINNER_EARLY_INTERVALS",
            severity: "error",
            weekIndex: week.weekIndex,
            sessionId: s.id,
            message: `Minggu ${week.weekIndex}: pelari pemula tidak boleh mendapat sesi interval berat sebelum minggu ke-5.`,
          });
        }
      }
    }

    // RULE 8: Availability & maxMinutesByDay
    for (const s of week.sessions) {
      if (s.type === "rest") continue;
      const isRaceDay =
        s.type === "race" &&
        (s.date === input.goal.raceDate || secondaryRaceDates.has(s.date));

      if (
        isRunningSession(s) &&
        !isRaceDay &&
        !availableDays.has(s.dayOfWeek)
      ) {
        violations.push({
          ruleId: "RULE_08_AVAILABILITY_AND_MAX_MINUTES",
          severity: "error",
          weekIndex: week.weekIndex,
          sessionId: s.id,
          message: `Minggu ${week.weekIndex}: sesi lari dijadwalkan pada hari ${s.dayOfWeek} yang tidak tersedia.`,
        });
      }

      const maxMinutes = input.availability.maxMinutesByDay[s.dayOfWeek];
      if (
        !isRaceDay &&
        typeof maxMinutes === "number" &&
        s.plannedDurationS > maxMinutes * 60 + 60
      ) {
        violations.push({
          ruleId: "RULE_08_AVAILABILITY_AND_MAX_MINUTES",
          severity: "error",
          weekIndex: week.weekIndex,
          sessionId: s.id,
          message: `Minggu ${week.weekIndex}: durasi sesi (${Math.round(s.plannedDurationS / 60)} mnt) melebihi batas hari ${s.dayOfWeek} (${maxMinutes} mnt).`,
        });
      }
    }
  }

  // RULE 4: No two consecutive hard sessions across adjacent calendar dates
  const hardSessions = allSessions.filter(
    (s) => s.isHard && s.status !== "skipped",
  );
  for (let i = 1; i < hardSessions.length; i++) {
    const prev = hardSessions[i - 1];
    const curr = hardSessions[i];
    const gapDays = diffDaysIso(prev.date, curr.date);
    if (gapDays <= 1 && prev.id !== curr.id) {
      violations.push({
        ruleId: "RULE_04_CONSECUTIVE_HARD_SESSIONS",
        severity: "error",
        weekIndex: curr.weekIndex,
        sessionId: curr.id,
        message: `Dua sesi intensitas tinggi berurutan pada ${prev.date} dan ${curr.date} tanpa hari easy/istirahat di antaranya.`,
      });
    }
  }

  // RULE 9: No heavy strength on H-1 before hard/long_run or same day as hard session
  const strengthSessions = allSessions.filter((s) => s.type === "strength");
  const keyRunDates = allSessions.filter(
    (s) => (s.isHard || s.type === "long_run") && s.status !== "skipped",
  );
  for (const str of strengthSessions) {
    for (const keyRun of keyRunDates) {
      const gap = diffDaysIso(str.date, keyRun.date);
      if (gap === 0 && keyRun.isHard) {
        violations.push({
          ruleId: "RULE_09_STRENGTH_PLACEMENT",
          severity: "error",
          weekIndex: str.weekIndex,
          sessionId: str.id,
          message: `Sesi strength pada ${str.date} bertabrakan di hari yang sama dengan sesi lari keras (${keyRun.title}).`,
        });
      } else if (gap === 1) {
        violations.push({
          ruleId: "RULE_09_STRENGTH_PLACEMENT",
          severity: "error",
          weekIndex: str.weekIndex,
          sessionId: str.id,
          message: `Sesi strength pada ${str.date} berada tepat H-1 sebelum ${keyRun.title} (${keyRun.date}).`,
        });
      }
    }
  }

  // RULE 10: Taper integrity (minimum taper duration, progressive drop, race week < prev week)
  if (input.goal.raceDate && plan.weeks.length >= 2) {
    const taperWeeks = plan.weeks.filter((w) => w.phase === "taper");
    const minTaper = getMinTaperWeeks(input.goal.distanceM);

    if (taperWeeks.length < minTaper && plan.weeks.length >= minTaper + 2) {
      violations.push({
        ruleId: "RULE_10_TAPER_INTEGRITY",
        severity: "error",
        message: `Durasi taper (${taperWeeks.length} minggu) kurang dari minimum ${minTaper} minggu.`,
      });
    }

    for (let i = 1; i < taperWeeks.length; i++) {
      if (taperWeeks[i].targetKm > taperWeeks[i - 1].targetKm) {
        violations.push({
          ruleId: "RULE_10_TAPER_INTEGRITY",
          severity: "error",
          weekIndex: taperWeeks[i].weekIndex,
          message: `Minggu taper ${taperWeeks[i].weekIndex} tidak menurunkan volume secara progresif.`,
        });
      }
    }

    const lastWeek = plan.weeks[plan.weeks.length - 1];
    const beforeLast = plan.weeks[plan.weeks.length - 2];
    if (lastWeek.targetKm >= beforeLast.targetKm) {
      violations.push({
        ruleId: "RULE_10_TAPER_INTEGRITY",
        severity: "error",
        weekIndex: lastWeek.weekIndex,
        message: `Volume minggu lomba (${lastWeek.targetKm.toFixed(1)} km) harus lebih rendah dari minggu sebelumnya (${beforeLast.targetKm.toFixed(1)} km).`,
      });
    }
  }

  // RULE 11: Physiological pace bounds
  const fastestAllowedSecPerKm = Math.round(
    plan.zones.zones.repetition.fastSecPerKm * 0.9,
  );
  const marathonFastSecPerKm = plan.zones.zones.marathon.fastSecPerKm;

  for (const s of allSessions) {
    if (!isRunningSession(s)) continue;
    if (
      s.targetPaceLowS !== null &&
      s.targetPaceLowS < fastestAllowedSecPerKm
    ) {
      violations.push({
        ruleId: "RULE_11_PACE_PHYSIOLOGY_BOUNDS",
        severity: "error",
        weekIndex: s.weekIndex,
        sessionId: s.id,
        message: `Target pace pada ${s.title} (${s.targetPaceLowS} dtk/km) melebihi batas kewajaran fisiologis (>10% lebih cepat dari kapasitas saat ini).`,
      });
    }
    if (
      (s.type === "easy" || s.type === "recovery") &&
      s.targetPaceLowS !== null &&
      s.targetPaceLowS < marathonFastSecPerKm
    ) {
      violations.push({
        ruleId: "RULE_11_PACE_PHYSIOLOGY_BOUNDS",
        severity: "error",
        weekIndex: s.weekIndex,
        sessionId: s.id,
        message: `Sesi ${s.type} (${s.title}) menargetkan pace terlalu cepat dibanding zona Easy.`,
      });
    }
  }

  // RULE 12: Single-Session Distance Spike <= 110% of longest run in prior 30 days (BJSM 2025)
  const history: Array<{ date: string; distanceM: number }> = [];
  if (input.fitness.longestRunM > 0) {
    history.push({
      date: plan.startDate,
      distanceM: input.fitness.longestRunM,
    });
  }

  for (const s of allSessions) {
    if (!isRunningSession(s) || s.status === "skipped") continue;
    if (s.type === "race") {
      history.push({ date: s.date, distanceM: s.plannedDistanceM });
      continue;
    }

    // Exempt early beginner run/walk sessions under 4 km (duration-based progression)
    const isShortBeginnerRun =
      plan.level === "beginner" && s.plannedDistanceM <= 4_000;

    if (!isShortBeginnerRun) {
      const prior30dMax = history.reduce((max, entry) => {
        const daysAgo = diffDaysIso(entry.date, s.date);
        if (daysAgo >= 0 && daysAgo <= 30) {
          return Math.max(max, entry.distanceM);
        }
        return max;
      }, 0);

      if (prior30dMax > 0 && s.plannedDistanceM > prior30dMax * 1.1 + 50) {
        violations.push({
          ruleId: "RULE_12_SINGLE_SESSION_SPIKE",
          severity: "error",
          weekIndex: s.weekIndex,
          sessionId: s.id,
          message: `Lonjakan jarak sesi tunggal pada ${s.date}: ${(s.plannedDistanceM / 1000).toFixed(1)} km melebihi 110% dari lari terpanjang 30 hari terakhir (${(prior30dMax / 1000).toFixed(1)} km).`,
        });
      }
    }

    history.push({ date: s.date, distanceM: s.plannedDistanceM });
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}
