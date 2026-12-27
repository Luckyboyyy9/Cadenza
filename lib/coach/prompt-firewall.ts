import {
  coachExplanationSchema,
  type CoachExplanation,
} from "@/lib/coach/explain-schema";
import type { SessionType, TrainingPhase } from "@/types/training";

export interface RawCoachCandidateLog {
  sessionDate: string;
  source: string; // e.g. 'manual' | 'garmin' | 'coros' | 'fit_file' | 'gpx_file' | 'tcx_file' | 'strava'
  rpe: number | null;
  feeling: string | null;
  // Defense-in-depth: free-text notes are NEVER forwarded to LLM
  notes?: unknown;
}

export interface RawCoachPromptInput {
  sessionType: SessionType;
  sessionTitle: string;
  weekIndex: number;
  phase: TrainingPhase;
  isCutback: boolean;
  plannedDistanceM: number | null;
  plannedDurationS: number | null;
  targetPaceLowS: number | null;
  targetPaceHighS: number | null;
  targetRpe: number | null;
  goalDistanceM: number | null;
  recentLogs: RawCoachCandidateLog[];
  // Defense-in-depth: explicitly ignored PII and free-text fields if passed by caller
  userId?: unknown;
  email?: unknown;
  displayName?: unknown;
  gpsCoordinates?: unknown;
  notes?: unknown;
}

export interface SanitizedCoachContext {
  sessionType: SessionType;
  sessionTitle: string;
  weekIndex: number;
  phase: TrainingPhase;
  isCutback: boolean;
  plannedDistanceKm: number | null;
  plannedDurationMin: number | null;
  targetPaceWindow: string | null;
  targetRpe: number | null;
  goalDistanceKm: number | null;
  recentSubjectiveSummary: Array<{
    date: string;
    source: string;
    rpe: number | null;
    feeling: string | null;
  }>;
}

function formatSecPerKm(sec: number): string {
  const rounded = Math.max(0, Math.round(sec));
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, "0")}/km`;
}

/**
 * Compliance Firewall (AGENTS.md Section 5 & 6):
 * 1. Excludes all Strava-sourced data (`source === 'strava'`) from LLM context.
 * 2. Strips all personal identifiers (userId, email, displayName) and raw GPS coordinates.
 * 3. Preserves only aggregate session parameters; LLM cannot mutate numbers.
 */
export function buildSanitizedCoachContext(
  input: RawCoachPromptInput,
): SanitizedCoachContext {
  const nonStravaLogs = (input.recentLogs ?? [])
    .filter((log) => log.source.toLowerCase() !== "strava")
    .slice(0, 4)
    .map((log) => ({
      date: log.sessionDate,
      source: log.source,
      rpe: typeof log.rpe === "number" ? log.rpe : null,
      feeling: log.feeling ?? null,
    }));

  let targetPaceWindow: string | null = null;
  if (input.targetPaceLowS && input.targetPaceHighS) {
    targetPaceWindow = `${formatSecPerKm(input.targetPaceLowS)} - ${formatSecPerKm(input.targetPaceHighS)}`;
  } else if (input.targetPaceLowS) {
    targetPaceWindow = formatSecPerKm(input.targetPaceLowS);
  }

  return {
    sessionType: input.sessionType,
    sessionTitle: input.sessionTitle,
    weekIndex: input.weekIndex,
    phase: input.phase,
    isCutback: input.isCutback,
    plannedDistanceKm:
      input.plannedDistanceM !== null
        ? Math.round((input.plannedDistanceM / 1000) * 10) / 10
        : null,
    plannedDurationMin:
      input.plannedDurationS !== null
        ? Math.round(input.plannedDurationS / 60)
        : null,
    targetPaceWindow,
    targetRpe: input.targetRpe,
    goalDistanceKm:
      input.goalDistanceM !== null
        ? Math.round((input.goalDistanceM / 1000) * 10) / 10
        : null,
    recentSubjectiveSummary: nonStravaLogs,
  };
}

/**
 * Compliance Firewall check: returns false if an activity comes from Strava,
 * ensuring Strava-sourced runs never enter any LLM polishing/explanation call.
 */
export function canPolishActivityWithLlm(
  provider: string | null | undefined,
): boolean {
  return (provider ?? "").trim().toLowerCase() !== "strava";
}

export interface SanitizedAutoReviewLlmContext {
  sessionType: SessionType;
  plannedKm: number;
  actualKm: number;
  avgHr: number | null;
  aerobicDecouplingPct: number | null;
  verdict: string;
}

/**
 * Sanitizes session auto-review data before any optional LLM wording polish (FR-35).
 * Returns null immediately when the matched activity originated from Strava so only
 * deterministic templates run.
 */
export function buildSanitizedAutoReviewLlmContext(input: {
  provider: string | null | undefined;
  sessionType: SessionType;
  plannedKm: number;
  actualKm: number;
  avgHr: number | null;
  aerobicDecouplingPct: number | null;
  verdict: string;
  userId?: unknown;
  email?: unknown;
  gpsCoordinates?: unknown;
}): SanitizedAutoReviewLlmContext | null {
  if (!canPolishActivityWithLlm(input.provider)) {
    return null;
  }

  return {
    sessionType: input.sessionType,
    plannedKm: Math.round(input.plannedKm * 10) / 10,
    actualKm: Math.round(input.actualKm * 10) / 10,
    avgHr: input.avgHr,
    aerobicDecouplingPct: input.aerobicDecouplingPct,
    verdict: input.verdict,
  };
}

export interface SanitizedWeeklyDigestLlmContext {
  weekIndex: number;
  plannedKm: number;
  actualKm: number;
  completedSessions: number;
  totalActiveSessions: number;
  easyZonePct: number;
  formState: "fresh" | "optimal" | "fatigued";
}

/**
 * Sanitizes weekly coach summary before any optional LLM wording polish (FR-36).
 * Returns null immediately if any contributing activity is sourced from Strava.
 */
export function buildSanitizedWeeklyDigestLlmContext(input: {
  activityProviders: string[];
  weekIndex: number;
  plannedKm: number;
  actualKm: number;
  completedSessions: number;
  totalActiveSessions: number;
  easyZonePct: number;
  formState: "fresh" | "optimal" | "fatigued";
  userId?: unknown;
  email?: unknown;
  gpsCoordinates?: unknown;
}): SanitizedWeeklyDigestLlmContext | null {
  const hasStrava = input.activityProviders.some(
    (provider) => !canPolishActivityWithLlm(provider),
  );
  if (hasStrava) {
    return null;
  }

  return {
    weekIndex: input.weekIndex,
    plannedKm: Math.round(input.plannedKm * 10) / 10,
    actualKm: Math.round(input.actualKm * 10) / 10,
    completedSessions: input.completedSessions,
    totalActiveSessions: input.totalActiveSessions,
    easyZonePct: Math.round(input.easyZonePct),
    formState: input.formState,
  };
}

const PHASE_DESCRIPTION_ID: Record<TrainingPhase, string> = {
  base: "fase fondasi aerobik",
  build: "fase pembangunan kapasitas kecepatan",
  peak: "fase puncak spesifik lomba",
  taper: "fase penurunan volume menuju garis start",
};

/**
 * Deterministic coach template fallback when LLM_API_KEY is absent or provider fails.
 */
export function generateFallbackCoachExplanation(
  ctx: SanitizedCoachContext,
): CoachExplanation {
  const phaseLabel = PHASE_DESCRIPTION_ID[ctx.phase] ?? "fase latihan aktif";
  const cutbackSuffix = ctx.isCutback
    ? " Pekan ini adalah minggu pemulihan (cutback) untuk menyerap adaptasi."
    : "";

  const latestPainOrTired = ctx.recentSubjectiveSummary.find(
    (l) => l.feeling === "pain" || l.feeling === "tired" || (l.rpe ?? 0) >= 8,
  );
  const recoveryWarning = latestPainOrTired
    ? " Karena sesi sebelumnya terasa berat/lelah, prioritaskan kenyamanan gerak dibanding mengejar batas atas pace."
    : "";

  const distPart =
    ctx.plannedDistanceKm && ctx.plannedDistanceKm > 0
      ? ` sejauh ${ctx.plannedDistanceKm} km`
      : "";
  const durPart =
    ctx.plannedDurationMin && ctx.plannedDurationMin > 0
      ? ` sekitar ${ctx.plannedDurationMin} menit`
      : "";
  const pacePart = ctx.targetPaceWindow
    ? ` di rentang pace ${ctx.targetPaceWindow}`
    : "";

  switch (ctx.sessionType) {
    case "easy":
    case "recovery":
      return {
        purpose:
          "Membangun kapilarisasi otot, efisiensi mitokondria, dan ketahanan tendon dengan stres mekanik minimal.",
        coachNote: `Pada Minggu ke-${ctx.weekIndex} (${phaseLabel}), jalankan ${ctx.sessionTitle}${distPart}${durPart}${pacePart} dalam zona percakapan nyaman.${cutbackSuffix}${recoveryWarning}`,
        tips: [
          "Gunakan tes bicara: pastikan Anda masih bisa mengucapkan kalimat penuh tanpa terengah-engah.",
          "Lakukan 5 menit ayunan kaki dinamis dan aktivasi pergelangan kaki sebelum langkah lari pertama.",
          "Minum 200-300 ml air sebelum mulai, terutama bila lari di cuaca lembap Indonesia.",
        ],
      };

    case "long_run":
      return {
        purpose:
          "Melatih efisiensi pembakaran lemak, ketahanan otot tungkai, dan ketenangan mental menghadapi durasi lomba.",
        coachNote: `Long run Minggu ke-${ctx.weekIndex}${distPart}${durPart}${pacePart} berfokus pada konsistensi ritme dari awal sampai akhir.${cutbackSuffix}${recoveryWarning}`,
        tips: [
          "Mulai 10-15 detik/km lebih santai pada 2 km pertama sebagai pemanasan bertahap.",
          "Rencanakan hidrasi berkala setiap 20-25 menit atau bawa botol genggam bila cuaca panas.",
          "Lanjutkan dengan peregangan betis dan Legs-Up-the-Wall 3-5 menit setelah selesai.",
        ],
      };

    case "tempo":
      return {
        purpose:
          "Meningkatkan ambang laktat (lactate threshold) agar Anda mampu mempertahankan pace cepat lebih lama tanpa penumpukan kelelahan.",
        coachNote: `Sesi kualitas ${ctx.sessionTitle} pada ${phaseLabel}${pacePart} menuntut kendali napas yang stabil—"nyaman tapi menantang".${cutbackSuffix}${recoveryWarning}`,
        tips: [
          "Awali dengan lari pemanasan easy 10 menit dan 2-3 kali strides singkat sebelum masuk blok tempo.",
          "Jaga agar tidak memulai terlalu cepat pada 5 menit awal blok tempo.",
          "Sisakan 5-10 menit pendinginan santai setelah blok utama untuk membantu pembersihan laktat.",
        ],
      };

    case "interval":
    case "hill_strides":
      return {
        purpose:
          "Meningkatkan VO2max, tenaga dorong otot, serta ekonomi langkah pada kecepatan tinggi.",
        coachNote: `Untuk ${ctx.sessionTitle} di Minggu ke-${ctx.weekIndex}, fokus pada kualitas tiap repetisi dan disiplin menjaga jeda pemulihan.${cutbackSuffix}${recoveryWarning}`,
        tips: [
          "Lakukan pemanasan dinamis lengkap dan minimal 10 menit easy jog sebelum repetisi pertama.",
          "Pertahankan postur tegak, bahu rileks, dan irama langkah cepat saat mulai lelah di repetisi akhir.",
          "Manfaatkan waktu jeda antar repetisi untuk jalan atau jog sangat pelan hingga napas kembali terkendali.",
        ],
      };

    case "strength":
      return {
        purpose:
          "Memperkuat stabilitas pinggul, bokong, betis (soleus), dan core untuk mengurangi risiko cedera saat volume lari naik.",
        coachNote: `Sesi kekuatan pelari (${ctx.sessionTitle}) pada ${phaseLabel} berfokus pada kontrol satu kaki, bukan mengangkat beban maksimal.${cutbackSuffix}`,
        tips: [
          "Fokus pada fase turun (eksentrik) secara perlahan 2-3 detik pada squat dan calf raise.",
          "Pantau posisi lutut agar selalu sejajar dengan jari kaki dan tidak jatuh ke dalam.",
          "Hentikan segera gerakan bila muncul nyeri tajam pada sendi atau tendon.",
        ],
      };

    case "mobility":
    case "cross_training":
    case "rest":
      return {
        purpose:
          "Mengembalikan kelenturan pinggul, pergelangan kaki, dan punggung atas agar langkah lari tetap efisien dan bebas kaku.",
        coachNote: `Pada ${ctx.sessionTitle}, jaga napas tenang dan bergerak dalam rentang nyaman tanpa memaksakan nyeri.${cutbackSuffix}`,
        tips: [
          "Tahan posisi regangan statis atau yoga selama 5 napas dalam tanpa menahan napas.",
          "Gunakan alas matras bila lutut terasa tertekan saat posisi half-kneeling.",
          "Catat bagian tubuh yang terasa paling kaku agar bisa diprioritaskan di sesi berikutnya.",
        ],
      };

    case "race":
      return {
        purpose:
          "Menyalurkan seluruh hasil adaptasi latihan secara terukur, cerdas secara taktis, dan aman hingga garis finis.",
        coachNote: `Hari lomba (${ctx.sessionTitle}) telah tiba! Percayai ritme target${pacePart} dan hindari terpancing euforia kilometer awal.`,
        tips: [
          "Mulai kilometer pertama tepat sesuai target pace—jangan menabung waktu terlalu agresif di awal.",
          "Ambil cairan di setiap pos hidrasi secara berkala sebelum rasa haus muncul.",
          "Siapkan nutrisi yang sudah pernah diuji sebelumnya saat latihan, hindari mencoba produk baru di hari lomba.",
        ],
      };
  }
}

const UNICODE_TAG_BLOCK_RE = /[\u{E0000}-\u{E007F}]/gu;
const EMOJI_STRIP_RE =
  /[\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
const THINK_BLOCK_RE = /<think>[\s\S]*?<\/think>/gi;
const MARKDOWN_IMAGE_RE = /!\[[^\]]*\]\([^)]*\)/g;
const HTML_TAG_RE = /<\/?[a-zA-Z][^>]*>/g;

/**
 * Strips leaked reasoning blocks (<think>), invisible Unicode Tag smuggling,
 * markdown image exfiltration payloads, HTML tags, and emojis from LLM strings
 * (adapted from KORA promptfoo-ai-eval & Claude-BugHunter).
 */
export function sanitizeCoachLlmText(value: string): string {
  return value
    .replace(THINK_BLOCK_RE, " ")
    .replace(UNICODE_TAG_BLOCK_RE, "")
    .replace(MARKDOWN_IMAGE_RE, "")
    .replace(HTML_TAG_RE, "")
    .replace(EMOJI_STRIP_RE, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses raw LLM response text (handling optional <think> blocks or ```json fences),
 * validates strict schema, and sanitizes every output field cleanly.
 */
export function parseAndSanitizeCoachJson(
  rawText: string,
): CoachExplanation | null {
  const withoutThink = rawText
    .replace(THINK_BLOCK_RE, "")
    .replace(UNICODE_TAG_BLOCK_RE, "")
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

  const validated = coachExplanationSchema.safeParse(parsedJson);
  if (!validated.success) return null;

  const cleaned: CoachExplanation = {
    purpose: sanitizeCoachLlmText(validated.data.purpose),
    coachNote: sanitizeCoachLlmText(validated.data.coachNote),
    tips: validated.data.tips
      .map((tip) => sanitizeCoachLlmText(tip))
      .filter((tip) => tip.length >= 4),
  };

  const revalidated = coachExplanationSchema.safeParse(cleaned);
  return revalidated.success ? revalidated.data : null;
}
