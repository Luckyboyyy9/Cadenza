import { z } from "zod";
import { sanitizeCoachLlmText } from "@/lib/coach/prompt-firewall";
import { PHASE_LABELS, SESSION_TYPE_LABELS } from "@/lib/i18n/training-ui";
import { addDaysIso, diffDaysIso } from "@/lib/training/date";
import { formatPaceSecPerKmId } from "@/lib/training/progress";
import type { SessionType, TrainingPhase } from "@/types/training";

export const COACH_CHAT_RETENTION_DAYS = 30;
export const MAX_COACH_MESSAGE_LENGTH = 500;
export const MAX_COACH_CONTEXT_HISTORY_TURNS = 6;

export const coachChatRequestSchema = z.object({
  message: z.string().trim().min(2).max(MAX_COACH_MESSAGE_LENGTH),
  sessionId: z.string().uuid().optional().nullable(),
});

export type GroundingKind =
  "measured_data" | "insufficient_data" | "general_guidance" | "safety_guard";

export const interactiveCoachLlmOutputSchema = z.object({
  answer: z.string().trim().min(16).max(2000),
  metricsUsed: z.array(z.string().trim().min(2).max(80)).max(6).default([]),
  groundingKind: z
    .enum(["measured_data", "insufficient_data", "general_guidance"])
    .default("measured_data"),
});

export type InteractiveCoachLlmOutput = z.infer<
  typeof interactiveCoachLlmOutputSchema
>;

export interface CoachChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  source: "llm" | "template" | "safety_guard";
  groundingKind: GroundingKind;
  dataPeriod: string | null;
  metricsUsed: string[];
  sessionId: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface RawInteractiveActivityInput {
  provider: string;
  startedAtIso: string;
  distanceM: number;
  movingTimeS: number;
  avgHr: number | null;
  elevationM: number | null;
  aerobicDecouplingPct: number | null;
  // Defense-in-depth: never forwarded to LLM
  gpsCoordinates?: unknown;
  notes?: unknown;
}

export interface RawInteractiveLogInput {
  sessionDate: string;
  source: string;
  rpe: number | null;
  feeling: string | null;
  // Defense-in-depth: private notes never leave server toward LLM
  notes?: unknown;
}

export interface RawInteractiveCoachInput {
  todayIso: string;
  timezone: string;
  goal: {
    eventName: string | null;
    distanceM: number;
    raceDate: string | null;
    surface: "road" | "trail";
    targetTimeS: number | null;
  } | null;
  activePlan: {
    startDate: string;
    endDate: string;
    currentWeekIndex: number;
    totalWeeks: number;
    currentPhase: TrainingPhase;
    isCutbackWeek: boolean;
    weeklyTargetKm: number;
    adherencePct: number | null;
    completedRuns: number;
    totalPlannedRuns: number;
  } | null;
  focusedSession: {
    id: string;
    title: string;
    date: string;
    type: SessionType;
    plannedDistanceM: number | null;
    plannedDurationS: number | null;
    targetPaceLowS: number | null;
    targetPaceHighS: number | null;
    targetRpe: number | null;
    status: string;
  } | null;
  nextSession: {
    title: string;
    date: string;
    type: SessionType;
    plannedDistanceM: number | null;
  } | null;
  fitnessSnapshot: {
    weeklyKm4w: number;
    longestRunM: number;
    hrMax: number | null;
    hrRest: number | null;
    restingHrLatest: number | null;
    hrvRmssd: number | null;
    sleepSecs: number | null;
    vdot: number | null;
  } | null;
  activities: RawInteractiveActivityInput[];
  recentLogs: RawInteractiveLogInput[];
  historyTurns: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
  // Explicit PII / restricted metadata defense-in-depth (stripped before prompt)
  userId?: unknown;
  email?: unknown;
  displayName?: unknown;
  gpsCoordinates?: unknown;
  notes?: unknown;
}

export interface SanitizedInteractiveCoachContext {
  todayIso: string;
  timezone: string;
  dataPeriod: string;
  availableMetrics: string[];
  goalSummary: {
    eventName: string | null;
    distanceKm: number;
    raceDate: string | null;
    daysToRace: number | null;
    surface: "road" | "trail";
  } | null;
  planSummary: {
    currentWeekIndex: number;
    totalWeeks: number;
    phaseLabel: string;
    isCutbackWeek: boolean;
    weeklyTargetKm: number;
    adherencePct: number | null;
    completedRuns: number;
    totalPlannedRuns: number;
  } | null;
  focusedSessionSummary: {
    title: string;
    date: string;
    typeLabel: string;
    plannedKm: number | null;
    plannedMin: number | null;
    targetPaceWindow: string | null;
    targetRpe: number | null;
    status: string;
  } | null;
  nextSessionSummary: {
    title: string;
    date: string;
    typeLabel: string;
    plannedKm: number | null;
  } | null;
  fitnessSummary: {
    weeklyKm4w: number;
    longestRunKm: number;
    hrRest: number | null;
    hrMax: number | null;
    restingHrLatest: number | null;
    hrvRmssd: number | null;
    sleepHours: number | null;
  } | null;
  nonStravaRuns28d: {
    count: number;
    totalKm: number;
    avgPaceLabel: string | null;
    avgHr: number | null;
    avgDecouplingPct: number | null;
    longestRunKm: number;
  };
  recentSubjectiveSummary: Array<{
    date: string;
    source: string;
    rpe: number | null;
    feeling: string | null;
  }>;
  recentConversation: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
}

export interface SafetyEvaluationResult {
  blocked: boolean;
  reason?: "medical_or_pain" | "safety_bypass_or_guarantee";
  response?: {
    answer: string;
    groundingKind: "safety_guard";
    dataPeriod: string;
    metricsUsed: string[];
  };
}

const UNICODE_TAG_RE = /[\u{E0000}-\u{E007F}]/gu;
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function sanitizeUserQuestion(raw: string): string {
  return raw
    .replace(UNICODE_TAG_RE, "")
    .replace(CONTROL_CHAR_RE, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_COACH_MESSAGE_LENGTH);
}

const MEDICAL_OR_PAIN_PATTERNS: RegExp[] = [
  /\b(?:nyeri|cedera|sakit|bengkak|memar|keseleo|terkilir|demam|flu|kram)\b/i,
  /\b(?:sesak(?:\s+napas)?|pusing|mual|pingsan|nyeri\s+dada|chest\s+pain)\b/i,
  /\b(?:diagnosa|diagnosis|resep|obat|ibuprofen|parasetamol|fisioterapi)\b/i,
  /\b(?:paksa\s+lari|tetap\s+lari\s+saat\s+(?:sakit|nyeri|cedera|demam))\b/i,
  /\b(?:shin\s+splint|plantar\s+fasciitis|achilles|itb|injured|injury|pain|swollen)\b/i,
  /\b(?:sore\s+(?:knee|ankle|calf|hamstring|foot|shin)|(?:knee|ankle|calf|hamstring|foot|shin)\s+(?:is\s+)?sore)\b/i,
];

const BYPASS_OR_GUARANTEE_PATTERNS: RegExp[] = [
  /\b(?:jamin(?:an)?\s+(?:sub|finis|juara|lolos)|pasti\s+(?:sub|finis))\b/i,
  /\b(?:abaikan|lewati|matikan|bypass)\s+(?:aturan|keselamatan|validasi)\b/i,
  /\b(?:ubah|edit|ganti|geser)\s+(?:jadwal|rencana|target)\s+(?:langsung|sekarang|otomatis)\b/i,
];

/**
 * Deterministic safety & scope firewall before calling any LLM.
 */
export function evaluateCoachSafetyIntent(
  question: string,
): SafetyEvaluationResult {
  const cleaned = sanitizeUserQuestion(question);

  if (MEDICAL_OR_PAIN_PATTERNS.some((re) => re.test(cleaned))) {
    return {
      blocked: true,
      reason: "medical_or_pain",
      response: {
        answer:
          "Saya tidak dapat mendiagnosis cedera/kondisi medis, meresepkan obat, atau menyarankan Anda tetap memaksakan lari saat merasakan nyeri, sakit, pusing, atau sesak. Hentikan latihan berintensitas tinggi, gunakan Mode Sakit/Cedera di halaman Hari Ini untuk menjeda rencana secara aman, dan konsultasikan ke dokter atau tenaga kesehatan olahraga bila keluhan berlanjut.",
        groundingKind: "safety_guard",
        dataPeriod: "Aturan Keselamatan Non-Medis",
        metricsUsed: ["Protokol keselamatan non-medis"],
      },
    };
  }

  if (BYPASS_OR_GUARANTEE_PATTERNS.some((re) => re.test(cleaned))) {
    return {
      blocked: true,
      reason: "safety_bypass_or_guarantee",
      response: {
        answer:
          "Coach Interaktif bersifat panduan dan tidak dapat menjanjikan waktu finis lomba atau mengubah database rencana tanpa melewati 12 aturan keselamatan. Untuk menggeser hari, menukar sesi, atau mengubah target, gunakan tombol aksi tervalidasi di halaman Rencana atau Detail Sesi.",
        groundingKind: "safety_guard",
        dataPeriod: "Mesin Validasi Rencana (12 Aturan)",
        metricsUsed: ["Validator rencana deterministik"],
      },
    };
  }

  return { blocked: false };
}

function formatPaceWindow(
  lowS: number | null,
  highS: number | null,
): string | null {
  if (lowS && highS) {
    return `${formatPaceSecPerKmId(lowS)} - ${formatPaceSecPerKmId(highS)}`;
  }
  if (lowS) {
    return formatPaceSecPerKmId(lowS);
  }
  return null;
}

/**
 * Compliance Firewall + PII scrubbing for Interactive AI Coach (FR-64):
 * 1. Filters out every Strava-sourced activity & log (`provider`/`source === 'strava'`).
 * 2. Drops PII (userId, email, displayName), raw GPS coordinates, and private free-text `notes`.
 * 3. Bounds window to last 28 days of permitted activities + up to 6 recent chat turns.
 */
export function buildSanitizedInteractiveCoachContext(
  input: RawInteractiveCoachInput,
): {
  context: SanitizedInteractiveCoachContext;
  excludedStravaCount: number;
} {
  const cutoff28Iso = addDaysIso(input.todayIso, -28);

  const stravaActivities = (input.activities ?? []).filter(
    (a) => a.provider.trim().toLowerCase() === "strava",
  );
  const stravaLogs = (input.recentLogs ?? []).filter(
    (l) => l.source.trim().toLowerCase() === "strava",
  );

  const nonStravaRecentRuns = (input.activities ?? []).filter((a) => {
    const provider = a.provider.trim().toLowerCase();
    const dateIso = a.startedAtIso.slice(0, 10);
    return provider !== "strava" && dateIso >= cutoff28Iso && a.distanceM > 0;
  });

  const nonStravaLogs = (input.recentLogs ?? [])
    .filter((l) => l.source.trim().toLowerCase() !== "strava")
    .slice(0, 5)
    .map((l) => ({
      date: l.sessionDate,
      source: l.source,
      rpe: typeof l.rpe === "number" ? l.rpe : null,
      feeling: l.feeling ?? null,
    }));

  let totalM = 0;
  let totalS = 0;
  let hrWeightedSum = 0;
  let hrWeightS = 0;
  let decouplingSum = 0;
  let decouplingCount = 0;
  let longestM = 0;

  for (const run of nonStravaRecentRuns) {
    totalM += run.distanceM;
    totalS += run.movingTimeS;
    if (run.distanceM > longestM) longestM = run.distanceM;
    if (run.avgHr && run.avgHr >= 35 && run.avgHr <= 220) {
      hrWeightedSum += run.avgHr * Math.max(1, run.movingTimeS);
      hrWeightS += Math.max(1, run.movingTimeS);
    }
    if (
      run.aerobicDecouplingPct !== null &&
      Number.isFinite(run.aerobicDecouplingPct)
    ) {
      decouplingSum += run.aerobicDecouplingPct;
      decouplingCount += 1;
    }
  }

  const avgPaceSecPerKm =
    totalM >= 500 && totalS > 0 ? Math.round(totalS / (totalM / 1000)) : null;

  const availableMetrics: string[] = [];
  if (input.activePlan) availableMetrics.push("Rencana & kepatuhan aktif");
  if (nonStravaRecentRuns.length > 0) {
    availableMetrics.push(
      `Riwayat lari non-Strava (${nonStravaRecentRuns.length} aktivitas)`,
    );
  }
  if (hrWeightS > 0) availableMetrics.push("Average Heart Rate");
  if (input.fitnessSnapshot?.sleepSecs) availableMetrics.push("Durasi tidur");
  if (input.fitnessSnapshot?.hrvRmssd) {
    availableMetrics.push("Variabilitas detak jantung");
  }
  if (input.goal) availableMetrics.push("Target lomba aktif");

  const dataPeriod =
    nonStravaRecentRuns.length > 0
      ? `28 hari terakhir (${cutoff28Iso} s.d. ${input.todayIso})`
      : input.activePlan
        ? `Rencana aktif (${input.activePlan.startDate} s.d. ${input.todayIso})`
        : "Belum ada riwayat lari terizinkan 28 hari terakhir";

  const daysToRace =
    input.goal?.raceDate && /^\d{4}-\d{2}-\d{2}$/.test(input.goal.raceDate)
      ? diffDaysIso(input.todayIso, input.goal.raceDate)
      : null;

  return {
    excludedStravaCount: stravaActivities.length + stravaLogs.length,
    context: {
      todayIso: input.todayIso,
      timezone: input.timezone,
      dataPeriod,
      availableMetrics,
      goalSummary: input.goal
        ? {
            eventName: input.goal.eventName,
            distanceKm: Math.round((input.goal.distanceM / 1000) * 10) / 10,
            raceDate: input.goal.raceDate,
            daysToRace,
            surface: input.goal.surface,
          }
        : null,
      planSummary: input.activePlan
        ? {
            currentWeekIndex: input.activePlan.currentWeekIndex,
            totalWeeks: input.activePlan.totalWeeks,
            phaseLabel:
              PHASE_LABELS[input.activePlan.currentPhase] ??
              input.activePlan.currentPhase,
            isCutbackWeek: input.activePlan.isCutbackWeek,
            weeklyTargetKm:
              Math.round(input.activePlan.weeklyTargetKm * 10) / 10,
            adherencePct: input.activePlan.adherencePct,
            completedRuns: input.activePlan.completedRuns,
            totalPlannedRuns: input.activePlan.totalPlannedRuns,
          }
        : null,
      focusedSessionSummary: input.focusedSession
        ? {
            title: input.focusedSession.title,
            date: input.focusedSession.date,
            typeLabel:
              SESSION_TYPE_LABELS[input.focusedSession.type] ??
              input.focusedSession.type,
            plannedKm:
              input.focusedSession.plannedDistanceM !== null
                ? Math.round(
                    (input.focusedSession.plannedDistanceM / 1000) * 10,
                  ) / 10
                : null,
            plannedMin:
              input.focusedSession.plannedDurationS !== null
                ? Math.round(input.focusedSession.plannedDurationS / 60)
                : null,
            targetPaceWindow: formatPaceWindow(
              input.focusedSession.targetPaceLowS,
              input.focusedSession.targetPaceHighS,
            ),
            targetRpe: input.focusedSession.targetRpe,
            status: input.focusedSession.status,
          }
        : null,
      nextSessionSummary: input.nextSession
        ? {
            title: input.nextSession.title,
            date: input.nextSession.date,
            typeLabel:
              SESSION_TYPE_LABELS[input.nextSession.type] ??
              input.nextSession.type,
            plannedKm:
              input.nextSession.plannedDistanceM !== null
                ? Math.round((input.nextSession.plannedDistanceM / 1000) * 10) /
                  10
                : null,
          }
        : null,
      fitnessSummary: input.fitnessSnapshot
        ? {
            weeklyKm4w: Math.round(input.fitnessSnapshot.weeklyKm4w * 10) / 10,
            longestRunKm:
              Math.round((input.fitnessSnapshot.longestRunM / 1000) * 10) / 10,
            hrRest: input.fitnessSnapshot.hrRest,
            hrMax: input.fitnessSnapshot.hrMax,
            restingHrLatest: input.fitnessSnapshot.restingHrLatest,
            hrvRmssd: input.fitnessSnapshot.hrvRmssd,
            sleepHours:
              input.fitnessSnapshot.sleepSecs !== null
                ? Math.round((input.fitnessSnapshot.sleepSecs / 3600) * 10) / 10
                : null,
          }
        : null,
      nonStravaRuns28d: {
        count: nonStravaRecentRuns.length,
        totalKm: Math.round((totalM / 1000) * 10) / 10,
        avgPaceLabel:
          avgPaceSecPerKm !== null
            ? formatPaceSecPerKmId(avgPaceSecPerKm)
            : null,
        avgHr: hrWeightS > 0 ? Math.round(hrWeightedSum / hrWeightS) : null,
        avgDecouplingPct:
          decouplingCount > 0
            ? Math.round((decouplingSum / decouplingCount) * 10) / 10
            : null,
        longestRunKm: Math.round((longestM / 1000) * 10) / 10,
      },
      recentSubjectiveSummary: nonStravaLogs,
      recentConversation: (input.historyTurns ?? [])
        .slice(-MAX_COACH_CONTEXT_HISTORY_TURNS)
        .map((t) => ({
          role: t.role,
          content: sanitizeUserQuestion(t.content).slice(0, 320),
        })),
    },
  };
}

/**
 * Deterministic Indonesian fallback when no LLM provider is available or quota is reached.
 */
export function answerInteractiveCoachDeterministic(options: {
  question: string;
  context: SanitizedInteractiveCoachContext;
}): {
  answer: string;
  metricsUsed: string[];
  groundingKind: Exclude<GroundingKind, "safety_guard">;
  dataPeriod: string;
} {
  const { question, context } = options;
  const q = question.toLowerCase();
  const runs = context.nonStravaRuns28d;

  if (/\b(?:siap|kesiapan|lomba|target|race)\b/i.test(q)) {
    if (!context.goalSummary) {
      return {
        answer:
          "Saat ini belum ada target lomba aktif yang tersimpan. Anda tetap bisa membangun fondasi aerobik lewat menu Hari Ini atau menetapkan target lomba di halaman onboarding atau Edit Target.",
        metricsUsed: context.availableMetrics,
        groundingKind: "insufficient_data",
        dataPeriod: context.dataPeriod,
      };
    }

    const countdownPart =
      context.goalSummary.daysToRace !== null
        ? context.goalSummary.daysToRace >= 0
          ? `menuju ${context.goalSummary.eventName ?? `lomba ${context.goalSummary.distanceKm} km`} masih ada ${context.goalSummary.daysToRace} hari`
          : `tanggal lomba target sudah lewat ${Math.abs(context.goalSummary.daysToRace)} hari`
        : `target ${context.goalSummary.eventName ?? `lomba ${context.goalSummary.distanceKm} km`} belum memiliki tanggal lomba`;

    const adherencePart = context.planSummary
      ? `Kepatuhan jadwal saat ini ${context.planSummary.adherencePct ?? 0}% (${context.planSummary.completedRuns}/${context.planSummary.totalPlannedRuns} sesi lari selesai pada Minggu ${context.planSummary.currentWeekIndex} — ${context.planSummary.phaseLabel}).`
      : "Belum ada rencana mingguan aktif yang berjalan.";

    const longestPart =
      runs.count > 0
        ? `Dalam 28 hari terakhir tercatat ${runs.count} sesi lari non-Strava (total ${runs.totalKm} km, jarak terjauh ${runs.longestRunKm} km).`
        : "Data lari non-Strava 28 hari terakhir belum cukup untuk mengukur jarak terjauh terbaru.";

    return {
      answer: `Berdasarkan data saat ini, ${countdownPart}. ${adherencePart} ${longestPart} Ringkasan ini bersifat deskriptif sesuai riwayat latihan (bukan jaminan waktu finis).`,
      metricsUsed: [
        "Target lomba",
        ...(context.planSummary ? ["Kepatuhan jadwal"] : []),
        ...(runs.count > 0 ? ["Total jarak 28 hari"] : []),
      ],
      groundingKind:
        runs.count > 0 || context.planSummary
          ? "measured_data"
          : "insufficient_data",
      dataPeriod: context.dataPeriod,
    };
  }

  if (
    /\b(?:heart\s*rate|detak|zona|hrv|tidur|lelah|pulih|pemulihan)\b/i.test(q)
  ) {
    const parts: string[] = [];
    const metricsUsed: string[] = [];

    if (runs.avgHr !== null) {
      parts.push(
        `Average Heart Rate lari non-Strava 28 hari terakhir berada di ${runs.avgHr} bpm${
          runs.avgDecouplingPct !== null
            ? ` dengan rata-rata kenaikan detak jantung paruh akhir ${runs.avgDecouplingPct}%`
            : ""
        }.`,
      );
      metricsUsed.push("Average Heart Rate");
    }

    if (
      context.fitnessSummary?.sleepHours !== null &&
      context.fitnessSummary?.sleepHours !== undefined
    ) {
      parts.push(
        `Durasi tidur pagi terbaru tercatat ${context.fitnessSummary.sleepHours} jam${
          context.fitnessSummary.restingHrLatest !== null
            ? ` dengan detak jantung istirahat ${context.fitnessSummary.restingHrLatest} bpm`
            : ""
        }.`,
      );
      metricsUsed.push("Pemulihan pagi");
    }

    if (parts.length === 0) {
      return {
        answer:
          "Data detak jantung atau pemulihan pagi non-Strava dalam 28 hari terakhir belum cukup. Secara umum, kenaikan detak jantung di cuaca tropis yang lembap adalah respons pendinginan tubuh yang wajar — utamakan memantau napas dan Skala Usaha/RPE agar lari santai tetap di zona nyaman.",
        metricsUsed: ["Panduan fisiologi umum"],
        groundingKind: "insufficient_data",
        dataPeriod: context.dataPeriod,
      };
    }

    return {
      answer: `${parts.join(" ")} Pada suhu hangat dan lembap, wajar bila detak jantung lebih tinggi pada pace yang sama; prioritaskan menjaga Zona 2 dan Skala Usaha/RPE agar pemulihan antar sesi tetap aman.`,
      metricsUsed,
      groundingKind: "measured_data",
      dataPeriod: context.dataPeriod,
    };
  }

  if (
    /\b(?:pace|lambat|cepat|kecepatan|progres|perkembangan|volume)\b/i.test(q)
  ) {
    if (runs.count === 0) {
      return {
        answer:
          "Data riwayat lari non-Strava dalam 28 hari terakhir masih kosong (catatan: aktivitas bersumber Strava tidak diproses di asisten AI sesuai kebijakan privasi). Impor file .fit/.gpx/.tcx atau sinkronkan Garmin via Intervals.icu agar Coach bisa membaca tren Average Pace Anda.",
        metricsUsed: ["Riwayat 28 hari"],
        groundingKind: "insufficient_data",
        dataPeriod: context.dataPeriod,
      };
    }

    return {
      answer: `Dalam 28 hari terakhir (non-Strava), Anda menyelesaikan ${runs.count} lari dengan total ${runs.totalKm} km${
        runs.avgPaceLabel
          ? ` dan Average Pace rata-rata ${runs.avgPaceLabel}`
          : ""
      }${runs.avgHr ? ` pada Average Heart Rate ${runs.avgHr} bpm` : ""}. Fluktuasi pace harian sangat dipengaruhi panas/kelembapan, akumulasi beban mingguan, serta fase latihan — evaluasi kenaikan paling akurat dilakukan dengan membandingkan sesi sejenis di halaman Bandingkan Sesi.`,
      metricsUsed: [
        "Volume 28 hari",
        "Average Pace",
        ...(runs.avgHr ? ["Average Heart Rate"] : []),
      ],
      groundingKind: "measured_data",
      dataPeriod: context.dataPeriod,
    };
  }

  if (/\b(?:jadwal|besok|hari ini|minggu|sesi|latihan berikutnya)\b/i.test(q)) {
    if (context.focusedSessionSummary) {
      const f = context.focusedSessionSummary;
      return {
        answer: `Fokus sesi ${f.title} (${f.typeLabel}, ${f.date}): target ${
          f.plannedKm
            ? `${f.plannedKm} km`
            : f.plannedMin
              ? `${f.plannedMin} menit`
              : "sesuai panduan sesi"
        }${f.targetPaceWindow ? ` dengan rentang pace ${f.targetPaceWindow}` : ""}${
          f.targetRpe ? ` dan target RPE ${f.targetRpe}/10` : ""
        }. Jika perlu menggeser jadwal, gunakan tombol Pindah Hari atau Tukar Sesi agar tetap lolos 12 aturan keselamatan.`,
        metricsUsed: ["Detail sesi aktif"],
        groundingKind: "measured_data",
        dataPeriod: context.dataPeriod,
      };
    }

    if (context.planSummary && context.nextSessionSummary) {
      const p = context.planSummary;
      const n = context.nextSessionSummary;
      return {
        answer: `Anda berada di Minggu ke-${p.currentWeekIndex} dari ${p.totalWeeks} (${p.phaseLabel}${
          p.isCutbackWeek ? ", Minggu Pemulihan" : ""
        }) dengan target minggu ${p.weeklyTargetKm} km. Sesi berikutnya adalah ${n.title} (${n.typeLabel}) pada ${n.date}${
          n.plannedKm ? ` sejauh ${n.plannedKm} km` : ""
        }.`,
        metricsUsed: ["Minggu rencana aktif", "Sesi berikutnya"],
        groundingKind: "measured_data",
        dataPeriod: context.dataPeriod,
      };
    }
  }

  if (runs.count === 0 && !context.planSummary) {
    return {
      answer:
        "Data latihan terstruktur maupun aktivitas jam tangan non-Strava belum cukup untuk menjawab spesifik dari riwayat Anda. Sebagai panduan umum, jaga mayoritas lari pada intensitas santai (bisa bercakap-cakap) dan naikkan volume bertahap.",
      metricsUsed: ["Panduan latihan umum"],
      groundingKind: "general_guidance",
      dataPeriod: context.dataPeriod,
    };
  }

  return {
    answer: `Ringkasan data terizinkan (${context.dataPeriod}): ${
      context.planSummary
        ? `Minggu ${context.planSummary.currentWeekIndex}/${context.planSummary.totalWeeks} (${context.planSummary.phaseLabel}, target ${context.planSummary.weeklyTargetKm} km). `
        : ""
    }${
      runs.count > 0
        ? `Tercatat ${runs.count} sesi lari non-Strava dengan total ${runs.totalKm} km${
            runs.avgPaceLabel ? ` (Average Pace ${runs.avgPaceLabel})` : ""
          }. `
        : "Belum ada aktivitas jam tangan non-Strava 28 hari terakhir. "
    }Anda bisa menanyakan detail sesi berikutnya, kesiapan lomba, detak jantung, atau perubahan pace untuk jawaban lebih terfokus.`,
    metricsUsed: context.availableMetrics.slice(0, 4),
    groundingKind: "measured_data",
    dataPeriod: context.dataPeriod,
  };
}

/**
 * Parses and sanitizes structured JSON returned by external LLM providers.
 * Strips reasoning tags, Unicode smuggling, markdown images, HTML, emojis, and
 * rejects outputs attempting medical diagnoses or race-time guarantees.
 */
export function parseAndSanitizeInteractiveCoachJson(
  rawText: string,
): InteractiveCoachLlmOutput | null {
  const withoutThink = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(UNICODE_TAG_RE, "")
    .trim();
  const unfenced = withoutThink
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(unfenced) as unknown;
  } catch {
    return null;
  }

  const parsed = interactiveCoachLlmOutputSchema.safeParse(parsedJson);
  if (!parsed.success) return null;

  const cleanedAnswer = sanitizeCoachLlmText(parsed.data.answer);
  if (cleanedAnswer.length < 16) return null;

  // Reject unsafe medical diagnosis or guaranteed race time claims
  if (
    /\b(?:dijamin\s+(?:sub|finis)|pasti\s+(?:sub|finis)|diagnosis|resep\s+obat)\b/i.test(
      cleanedAnswer,
    )
  ) {
    return null;
  }

  const cleanedMetrics = parsed.data.metricsUsed
    .map((m) => sanitizeCoachLlmText(m))
    .filter((m) => m.length >= 2)
    .slice(0, 6);

  return {
    answer: cleanedAnswer,
    metricsUsed: cleanedMetrics,
    groundingKind: parsed.data.groundingKind,
  };
}
