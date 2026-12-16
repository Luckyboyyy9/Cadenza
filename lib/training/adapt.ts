import type {
  ActualActivityLog,
  AdaptationActionType,
  AdaptationResult,
  AdaptationSnapshot,
  GeneratedPlan,
  MorningWellnessSnapshot,
  PlanInput,
  PlannedSession,
} from "@/types/training";
import { addDaysIso, diffDaysIso, getDayOfWeekIso } from "@/lib/training/date";
import {
  calculateVdot,
  deriveTrainingZonesFromVdot,
} from "@/lib/training/zones";
import { isRunningSession, validatePlan } from "@/lib/training/validate";

export function calculateSrpe(durationS: number, rpe: number): number {
  if (durationS <= 0 || rpe <= 0) return 0;
  return Math.round((durationS / 60) * rpe * 10) / 10;
}

/**
 * Banister TRIMP (Training Impulse) from smartwatch heart-rate telemetry.
 */
export function calculateTrimp(options: {
  durationS: number;
  avgHr: number;
  hrRest: number;
  hrMax: number;
}): number | null {
  const { durationS, avgHr, hrRest, hrMax } = options;
  if (durationS <= 0 || hrMax <= hrRest) return null;
  const hrr = Math.min(1, Math.max(0, (avgHr - hrRest) / (hrMax - hrRest)));
  const durationMin = durationS / 60;
  const trimp = durationMin * hrr * 0.64 * Math.exp(1.92 * hrr);
  return Math.round(trimp * 10) / 10;
}

function clonePlan(plan: GeneratedPlan): GeneratedPlan {
  return structuredClone(plan);
}

function captureSnapshot(
  plan: GeneratedPlan,
  weekIndex: number,
): AdaptationSnapshot {
  const week =
    plan.weeks.find((w) => w.weekIndex === weekIndex) ?? plan.weeks[0];
  const statuses: AdaptationSnapshot["sessionStatuses"] = {};
  for (const s of week.sessions) {
    statuses[s.id] = s.status;
  }
  return {
    weekIndex: week.weekIndex,
    targetKm: week.targetKm,
    hardSessionCount: week.sessions.filter(
      (s) => s.isHard && s.status !== "skipped",
    ).length,
    vdot: plan.zones.vdot,
    sessionStatuses: statuses,
  };
}

function downgradeSessionToEasy(
  session: PlannedSession,
  plan: GeneratedPlan,
  isTrail = false,
): void {
  session.type = "easy";
  session.title = "Easy Recovery Run (Adaptasi)";
  session.purpose =
    "Menurunkan beban intensitas sementara untuk memulihkan kelelahan.";
  session.isHard = false;
  session.targetPaceLowS = isTrail ? null : plan.zones.zones.easy.fastSecPerKm;
  session.targetPaceHighS = isTrail ? null : plan.zones.zones.easy.slowSecPerKm;
  session.targetRpe = 3;
  session.structure = [];
}

function scaleWeekVolume(
  plan: GeneratedPlan,
  weekIndex: number,
  factor: number,
) {
  const week = plan.weeks.find((w) => w.weekIndex === weekIndex);
  if (!week) return;

  for (const s of week.sessions) {
    if (isRunningSession(s) && s.type !== "race" && s.status === "scheduled") {
      s.plannedDistanceM = Math.max(
        1_500,
        Math.floor((s.plannedDistanceM * factor) / 100) * 100,
      );
      s.plannedDurationS = Math.round(s.plannedDurationS * factor);
    }
  }
  const sumM = week.sessions
    .filter((s) => isRunningSession(s) && s.type !== "race")
    .reduce((acc, s) => acc + s.plannedDistanceM, 0);
  week.targetKm = Math.round((sumM / 1000) * 10) / 10;
}

export interface AdaptPlanOptions {
  plan: GeneratedPlan;
  input: PlanInput;
  currentWeekIndex: number;
  evaluationDateIso: string;
  logs: ActualActivityLog[];
  missedSessionIds?: string[];
  /** Explicit days since last completed activity (pure, no Date.now()) */
  daysSinceLastActivity?: number;
  /** Optional morning recovery wellness metrics (Intervals.icu RHR, HRV, sleep) */
  morningWellness?: MorningWellnessSnapshot | null;
}

function buildUpdatedZonesFromVdot(
  prevZones: GeneratedPlan["zones"],
  newVdot: number,
): GeneratedPlan["zones"] {
  const recalibrated = deriveTrainingZonesFromVdot(newVdot, "vdot");
  for (const key of [
    "easy",
    "marathon",
    "threshold",
    "interval",
    "repetition",
  ] as const) {
    if (prevZones.zones[key].targetHr) {
      recalibrated.zones[key].targetHr = prevZones.zones[key].targetHr;
    }
  }
  return {
    ...recalibrated,
    trainingMode: prevZones.trainingMode,
    hrZonesSource: prevZones.hrZonesSource,
    hrMax: prevZones.hrMax,
    hrRest: prevZones.hrRest,
  };
}

function applyZonesToFutureSessions(
  plan: GeneratedPlan,
  focusWeekIdx: number,
): void {
  for (const w of plan.weeks) {
    if (w.weekIndex < focusWeekIdx) continue;
    for (const s of w.sessions) {
      if (s.status !== "scheduled") continue;
      if (s.type === "easy" || s.type === "long_run") {
        s.targetPaceLowS = plan.zones.zones.easy.fastSecPerKm;
        s.targetPaceHighS = plan.zones.zones.easy.slowSecPerKm;
      } else if (s.type === "tempo") {
        s.targetPaceLowS = plan.zones.zones.threshold.fastSecPerKm;
        s.targetPaceHighS = plan.zones.zones.threshold.slowSecPerKm;
      } else if (s.type === "interval") {
        s.targetPaceLowS = plan.zones.zones.interval.fastSecPerKm;
        s.targetPaceHighS = plan.zones.zones.interval.slowSecPerKm;
      }
    }
  }
}

function detectMorningWellnessFatigue(
  wellness: MorningWellnessSnapshot | null | undefined,
): string | null {
  if (!wellness) return null;
  const triggers: string[] = [];

  if (
    typeof wellness.sleepSecs === "number" &&
    wellness.sleepSecs > 0 &&
    wellness.sleepSecs < 19_800
  ) {
    const hours = Math.round((wellness.sleepSecs / 3600) * 10) / 10;
    triggers.push(`Durasi Tidur ${hours} jam (< 5,5 jam)`);
  }
  if (
    typeof wellness.restingHrLatest === "number" &&
    typeof wellness.restingHrBaseline === "number" &&
    wellness.restingHrLatest - wellness.restingHrBaseline >= 6
  ) {
    const delta = Math.round(
      wellness.restingHrLatest - wellness.restingHrBaseline,
    );
    triggers.push(
      `Detak Jantung Istirahat naik +${delta} denyut/menit di atas rata-rata`,
    );
  }
  if (
    typeof wellness.hrvRmssd === "number" &&
    typeof wellness.hrvBaseline === "number" &&
    wellness.hrvBaseline > 0 &&
    (wellness.hrvRmssd - wellness.hrvBaseline) / wellness.hrvBaseline <= -0.15
  ) {
    const dropPct = Math.round(
      ((wellness.hrvBaseline - wellness.hrvRmssd) / wellness.hrvBaseline) * 100,
    );
    triggers.push(
      `Variabilitas Detak Jantung turun ${dropPct}% di bawah rata-rata`,
    );
  }

  return triggers.length > 0 ? triggers.join("; ") : null;
}

/**
 * Deterministic plan adaptation engine based on docs/TRAINING_LOGIC.md Section 9.
 * Outputs structured before/after/reason snapshots and always validates via validatePlan().
 */
export function adaptPlan(options: AdaptPlanOptions): AdaptationResult {
  const {
    plan,
    input,
    currentWeekIndex,
    evaluationDateIso,
    logs,
    missedSessionIds = [],
    daysSinceLastActivity = 0,
    morningWellness = null,
  } = options;

  const updatedPlan = clonePlan(plan);
  const targetWeekIdx = Math.min(
    updatedPlan.weeks.length,
    Math.max(1, currentWeekIndex),
  );
  const nextWeekIdx = Math.min(updatedPlan.weeks.length, targetWeekIdx + 1);
  const focusWeekIdx =
    nextWeekIdx !== targetWeekIdx ? nextWeekIdx : targetWeekIdx;

  const before = captureSnapshot(plan, focusWeekIdx);
  const actions: AdaptationActionType[] = [];
  const reasons: string[] = [];

  const currentWeek = updatedPlan.weeks.find(
    (w) => w.weekIndex === targetWeekIdx,
  )!;
  const nextWeek = updatedPlan.weeks.find((w) => w.weekIndex === focusWeekIdx)!;

  // 1. Compute internal & external load metrics (only evaluate sessions due so far, not future days of the week)
  const loggedSessionIds = new Set(logs.map((l) => l.sessionId));
  const dueRunM = currentWeek.sessions
    .filter(
      (s) =>
        isRunningSession(s) &&
        s.type !== "race" &&
        (s.date < evaluationDateIso ||
          s.status === "completed" ||
          loggedSessionIds.has(s.id)),
    )
    .reduce((sum, s) => sum + s.plannedDistanceM, 0);
  const actualRunM = logs.reduce((sum, l) => sum + l.actualDistanceM, 0);
  const adherencePct =
    dueRunM > 0 ? Math.round((actualRunM / dueRunM) * 1000) / 10 : 100;

  const totalSrpe =
    Math.round(
      logs.reduce(
        (sum, l) => sum + (l.rpe ? calculateSrpe(l.actualDurationS, l.rpe) : 0),
        0,
      ) * 10,
    ) / 10;

  const trimpValues = logs
    .map((l) =>
      l.avgHr && l.hrRest && l.hrMax
        ? calculateTrimp({
            durationS: l.actualDurationS,
            avgHr: l.avgHr,
            hrRest: l.hrRest,
            hrMax: l.hrMax,
          })
        : null,
    )
    .filter((v): v is number => v !== null);
  const totalTrimp =
    trimpValues.length > 0
      ? Math.round(trimpValues.reduce((a, b) => a + b, 0) * 10) / 10
      : null;

  const decouplingValues = logs
    .map((l) => l.aerobicDecouplingPct)
    .filter((v): v is number => typeof v === "number");
  const maxDecouplingPct =
    decouplingValues.length > 0 ? Math.max(...decouplingValues) : null;

  const longestLogM = logs.reduce(
    (max, l) => Math.max(max, l.actualDistanceM),
    0,
  );
  const singleSessionSpikePct =
    input.fitness.longestRunM > 0 && longestLogM > 0
      ? Math.round(
          ((longestLogM - input.fitness.longestRunM) /
            input.fitness.longestRunM) *
            1000,
        ) / 10
      : null;

  // 2. Process missed sessions (never double up; optionally reschedule long_run <= 2 days)
  const availableDays = new Set(input.availability.daysAvailable);
  for (const missedId of missedSessionIds) {
    const session = currentWeek.sessions.find((s) => s.id === missedId);
    if (!session) continue;

    if (session.type === "long_run") {
      // Look for a safe open day within +1..+2 days that does not collide with a hard run
      let moved = false;
      for (const offset of [1, 2]) {
        const candDate = addDaysIso(session.date, offset);
        const candDow = getDayOfWeekIso(candDate);
        const alreadyOccupied = updatedPlan.weeks.some((w) =>
          w.sessions.some((s) => s.date === candDate && isRunningSession(s)),
        );
        const adjacentToHard = updatedPlan.weeks.some((w) =>
          w.sessions.some(
            (s) => s.isHard && Math.abs(diffDaysIso(s.date, candDate)) <= 1,
          ),
        );
        if (availableDays.has(candDow) && !alreadyOccupied && !adjacentToHard) {
          session.movedFrom = session.date;
          session.date = candDate;
          session.dayOfWeek = candDow;
          session.status = "moved";
          actions.push("reschedule_long_run");
          reasons.push(
            `Long run terlewat digeser aman ke ${candDate} (≤ 2 hari, tanpa menggandakan sesi).`,
          );
          moved = true;
          break;
        }
      }
      if (!moved) {
        session.status = "skipped";
        reasons.push(
          "Long run terlewat dilewati tanpa digandakan ke hari lain agar beban tetap aman.",
        );
      }
    } else {
      session.status = "skipped";
      reasons.push(
        `Sesi ${session.title} ditandai terlewat tanpa digandakan ke hari lain.`,
      );
    }
  }

  // 3. Recalibrate pace zones on new road/non-trail race or time-trial benchmark
  const isTrailPlan = input.goal.surface === "trail";
  const raceLog = logs.find(
    (l) => l.isRaceResult && l.actualDistanceM >= 800 && l.actualDurationS > 0,
  );
  if (raceLog && !isTrailPlan) {
    const newVdot = calculateVdot(
      raceLog.actualDistanceM,
      raceLog.actualDurationS,
    );
    updatedPlan.zones = buildUpdatedZonesFromVdot(updatedPlan.zones, newVdot);
    applyZonesToFutureSessions(updatedPlan, focusWeekIdx);
    actions.push("recalibrate_zones");
    reasons.push(
      `Zona pace dikalibrasi ulang ke Skor Kebugaran Lari ${newVdot} berdasarkan hasil lomba/tes terbaru.`,
    );
  }

  // 4. Pain report overrides all progression -> pause hard sessions immediately
  const hasPain = logs.some((l) => l.feeling === "pain");
  if (hasPain) {
    for (const w of updatedPlan.weeks) {
      if (w.weekIndex !== targetWeekIdx && w.weekIndex !== focusWeekIdx) {
        continue;
      }
      for (const s of w.sessions) {
        if (
          s.date >= evaluationDateIso &&
          (s.isHard || s.type === "long_run")
        ) {
          s.type = "mobility";
          s.title = "Istirahat & Pemulihan (Sinyal Nyeri)";
          s.purpose =
            "Hentikan sesi keras saat muncul nyeri tidak biasa; utamakan istirahat dan konsultasi ke tenaga kesehatan bila berlanjut.";
          s.plannedDistanceM = 0;
          s.plannedDurationS = 900;
          s.targetPaceLowS = null;
          s.targetPaceHighS = null;
          s.targetRpe = 2;
          s.isHard = false;
          s.structure = [];
        }
      }
    }
    actions.push("pause_for_pain");
    reasons.push(
      "Terdeteksi laporan nyeri: seluruh sesi keras terdekat dihentikan sementara. Istirahat dan periksakan ke tenaga kesehatan bila nyeri menetap.",
    );
  }

  // 5. Absence >= 14 days -> gradual rebuild (-25% volume + easy only)
  if (!hasPain && daysSinceLastActivity >= 14) {
    scaleWeekVolume(updatedPlan, focusWeekIdx, 0.75);
    for (const s of nextWeek.sessions) {
      if (s.isHard && s.type !== "race") {
        downgradeSessionToEasy(s, updatedPlan);
      }
    }
    actions.push("rebuild_after_absence");
    reasons.push(
      `Absen ${daysSinceLastActivity} hari (≥ 2 minggu): volume minggu berikutnya diturunkan 25% dan sesi keras diubah ke Easy untuk mulai ulang bertahap.`,
    );
  }

  // 6. Consecutive high RPE (2+ sessions >= expected + 2), aerobic decoupling (> 8%), or morning wellness fatigue
  const highRpeLogs = logs.filter((l) => {
    if (typeof l.rpe !== "number") return false;
    const matched = currentWeek.sessions.find((s) => s.id === l.sessionId);
    const expectedRpe = matched?.targetRpe ?? 4;
    return l.rpe >= expectedRpe + 2;
  });
  const wellnessFatigueReason = detectMorningWellnessFatigue(morningWellness);

  if (
    !hasPain &&
    daysSinceLastActivity < 14 &&
    (highRpeLogs.length >= 2 ||
      (maxDecouplingPct !== null && maxDecouplingPct > 8) ||
      wellnessFatigueReason !== null)
  ) {
    const nextHard = nextWeek.sessions.find(
      (s) => s.isHard && s.type !== "race" && s.status === "scheduled",
    );
    if (nextHard) {
      downgradeSessionToEasy(nextHard, updatedPlan, isTrailPlan);
    }
    actions.push("downgrade_hard_to_easy");
    reasons.push(
      wellnessFatigueReason
        ? `Sinyal pemulihan pagi (${wellnessFatigueReason}): 1 sesi keras diubah menjadi Lari Santai agar tubuh pulih aman.`
        : highRpeLogs.length >= 2
          ? "Skala Usaha aktual lebih tinggi dari target pada 2+ sesi berturut-turut: 1 sesi keras diubah menjadi Lari Santai. Evaluasi tidur, hidrasi, dan stres."
          : `Kenaikan detak jantung di paruh akhir lari mencapai ${maxDecouplingPct}% (> 8%): 1 sesi keras diubah menjadi Lari Santai untuk menjaga fondasi aerobik.`,
    );
  }

  // 7. Weekly adherence adaptation (<70% reduce, 70-89% hold, >=90% maintain or safe aerobic progression)
  if (!hasPain && daysSinceLastActivity < 14) {
    if (adherencePct < 70) {
      scaleWeekVolume(updatedPlan, focusWeekIdx, 0.85);
      actions.push("reduce_volume");
      reasons.push(
        `Kepatuhan minggu ${targetWeekIdx} sebesar ${adherencePct}% (< 70%): volume minggu berikutnya diturunkan 15% agar transisi tetap aman.`,
      );
    } else if (adherencePct < 90 && nextWeek.targetKm > currentWeek.targetKm) {
      const holdFactor = currentWeek.targetKm / Math.max(1, nextWeek.targetKm);
      scaleWeekVolume(updatedPlan, focusWeekIdx, holdFactor);
      actions.push("hold_volume");
      reasons.push(
        `Kepatuhan minggu ${targetWeekIdx} sebesar ${adherencePct}% (70–90%): volume minggu berikutnya ditahan setara minggu ini tanpa mengejar sesi terlewat.`,
      );
    } else if (
      !isTrailPlan &&
      !raceLog &&
      adherencePct >= 90 &&
      highRpeLogs.length === 0 &&
      wellnessFatigueReason === null &&
      (maxDecouplingPct === null || maxDecouplingPct <= 5) &&
      !actions.includes("downgrade_hard_to_easy")
    ) {
      const easyFastTarget = updatedPlan.zones.zones.easy.fastSecPerKm;
      const easyHrCeiling = updatedPlan.zones.zones.easy.targetHr?.maxBpm;
      const strongCalmLogs = logs.filter((l) => {
        if (l.actualDistanceM < 4_000 || l.actualDurationS <= 0) return false;
        if (l.rpe !== undefined && l.rpe > 4) return false;
        if (
          easyHrCeiling &&
          typeof l.avgHr === "number" &&
          l.avgHr > easyHrCeiling + 2
        ) {
          return false;
        }
        const paceSec = l.actualDurationS / (l.actualDistanceM / 1000);
        return paceSec <= easyFastTarget * 0.95;
      });

      if (strongCalmLogs.length >= 2) {
        const currentVdot = updatedPlan.zones.vdot ?? 36;
        const bumpedVdot = Math.round((currentVdot + 1.2) * 10) / 10;
        updatedPlan.zones = buildUpdatedZonesFromVdot(
          updatedPlan.zones,
          bumpedVdot,
        );
        applyZonesToFutureSessions(updatedPlan, focusWeekIdx);
        actions.push("recalibrate_zones");
        reasons.push(
          `Efisiensi aerobik membaik stabil (lari santai lebih cepat ≥ 5% dengan Skala Usaha & detak jantung tetap tenang): target pace latihan dinaikkan bertahap ke Skor Kebugaran Lari ${bumpedVdot}.`,
        );
      } else if (actions.length === 0) {
        actions.push("maintain_plan");
        reasons.push(
          `Kepatuhan ${adherencePct}% dengan respons beban baik: lanjut sesuai rencana.`,
        );
      }
    } else if (actions.length === 0) {
      actions.push("maintain_plan");
      reasons.push(
        `Kepatuhan ${adherencePct}% dengan respons beban baik: lanjut sesuai rencana.`,
      );
    }
  }

  // Ensure downstream weeks never violate Rules 1, 2, 6, 10, or 12 after adaptation
  const adjustedInput: PlanInput = {
    ...input,
    fitness: {
      ...input.fitness,
      longestRunM: Math.max(input.fitness.longestRunM, longestLogM),
    },
  };

  for (let pass = 0; pass < 5; pass++) {
    // 1. Re-normalize weekly volume curve tracking lastNonCutbackKm across cutback weeks
    let lastNonCutbackKm =
      adjustedInput.fitness.weeklyKm4w > 0
        ? adjustedInput.fitness.weeklyKm4w
        : updatedPlan.weeks[0].targetKm;

    for (let i = 0; i < updatedPlan.weeks.length; i++) {
      const prev = i > 0 ? updatedPlan.weeks[i - 1] : null;
      const curr = updatedPlan.weeks[i];

      if (i >= focusWeekIdx) {
        if (curr.phase !== "taper" && !curr.isCutback) {
          const maxRatio =
            input.prefs.riskTolerance === "conservative"
              ? 1.065
              : input.prefs.riskTolerance === "aggressive"
                ? 1.115
                : 1.095;
          const refKm =
            prev && !prev.isCutback ? prev.targetKm : lastNonCutbackKm;
          const capKm = Math.max(
            refKm * maxRatio,
            refKm < 20 ? refKm + 2.8 : 0,
          );
          if (curr.targetKm > capKm) {
            scaleWeekVolume(updatedPlan, curr.weekIndex, capKm / curr.targetKm);
          }
        } else if (curr.isCutback && prev && curr.targetKm >= prev.targetKm) {
          scaleWeekVolume(
            updatedPlan,
            curr.weekIndex,
            (prev.targetKm * 0.75) / Math.max(1, curr.targetKm),
          );
        } else if (
          curr.phase === "taper" &&
          prev &&
          curr.targetKm >= prev.targetKm
        ) {
          scaleWeekVolume(
            updatedPlan,
            curr.weekIndex,
            (prev.targetKm * 0.72) / Math.max(1, curr.targetKm),
          );
        }
      }

      if (curr.phase !== "taper" && !curr.isCutback) {
        lastNonCutbackKm = curr.targetKm;
      }
    }

    const check = validatePlan(updatedPlan, adjustedInput);
    if (check.valid) break;

    // 2. Repair any downstream single-session distance spikes or quality-share overflows
    for (const v of check.violations) {
      if (v.ruleId === "RULE_12_SINGLE_SESSION_SPIKE" && v.sessionId) {
        const flat = updatedPlan.weeks
          .flatMap((w) => w.sessions)
          .filter((s) => isRunningSession(s) && s.status !== "skipped")
          .sort((a, b) => a.date.localeCompare(b.date));

        const seenHistory: Array<{ date: string; distanceM: number }> = [];
        if (adjustedInput.fitness.longestRunM > 0) {
          seenHistory.push({
            date: updatedPlan.startDate,
            distanceM: adjustedInput.fitness.longestRunM,
          });
        }
        for (const s of flat) {
          if (s.id === v.sessionId) {
            const prior30dMax = seenHistory.reduce((mx, e) => {
              const d = diffDaysIso(e.date, s.date);
              return d >= 0 && d <= 30 ? Math.max(mx, e.distanceM) : mx;
            }, 0);
            if (prior30dMax > 0) {
              const safeM = Math.max(
                1_500,
                Math.floor((prior30dMax * 1.08) / 100) * 100,
              );
              const ratio = safeM / Math.max(1, s.plannedDistanceM);
              s.plannedDistanceM = safeM;
              s.plannedDurationS = Math.round(s.plannedDurationS * ratio);
            }
            break;
          }
          seenHistory.push({ date: s.date, distanceM: s.plannedDistanceM });
        }
      }

      if (v.ruleId === "RULE_06_QUALITY_VOLUME_CAP" && v.weekIndex) {
        const wk = updatedPlan.weeks.find((w) => w.weekIndex === v.weekIndex);
        if (wk) {
          for (const s of wk.sessions) {
            if (s.isHard && s.type !== "race") {
              downgradeSessionToEasy(s, updatedPlan, isTrailPlan);
              break;
            }
          }
        }
      }
    }

    // Recompute targetKm for modified weeks
    for (const wk of updatedPlan.weeks) {
      const sumM = wk.sessions
        .filter((s) => isRunningSession(s) && s.type !== "race")
        .reduce((acc, s) => acc + s.plannedDistanceM, 0);
      if (sumM > 0) {
        wk.targetKm = Math.round((sumM / 1000) * 10) / 10;
      }
    }
  }

  const validation = validatePlan(updatedPlan, adjustedInput);
  const after = captureSnapshot(updatedPlan, focusWeekIdx);
  const changed =
    actions.some((a) => a !== "maintain_plan") ||
    before.targetKm !== after.targetKm ||
    before.hardSessionCount !== after.hardSessionCount ||
    before.vdot !== after.vdot;

  return {
    changed,
    actions,
    reason: reasons.join(" "),
    before,
    after,
    updatedPlan,
    validation,
    metrics: {
      adherencePct,
      totalSrpe,
      totalTrimp,
      maxDecouplingPct,
      singleSessionSpikePct,
    },
  };
}
