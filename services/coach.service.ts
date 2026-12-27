import type { SupabaseClient } from "@supabase/supabase-js";
import {
  coachExplanationSchema,
  type CoachExplanation,
} from "@/lib/coach/explain-schema";
import {
  buildSanitizedCoachContext,
  generateFallbackCoachExplanation,
  parseAndSanitizeCoachJson,
  type RawCoachCandidateLog,
  type SanitizedCoachContext,
} from "@/lib/coach/prompt-firewall";
import type { Database, Json } from "@/lib/db/database.types";
import type { SessionType, TrainingPhase } from "@/types/training";

function parseTipsJson(raw: Json): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string");
}

function buildSessionExplainSystemPrompt(): string {
  return [
    "Anda adalah pelatih lari Cadenza berbahasa Indonesia yang hangat, akurat secara fisiologi, dan bebas emotikon/emoji.",
    "Tugas Anda: tulis ulang penjelasan kualitatif sesi latihan dalam JSON ketat.",
    "ATURAN KETAT:",
    "1. JANGAN PERNAH mengubah, menambah, atau mengarang angka jarak, durasi, pace, atau RPE baru.",
    "2. Kembalikan HANYA JSON valid berbentuk:",
    '{"purpose":"1-2 kalimat tujuan fisiologis","coachNote":"1-2 kalimat panduan taktis untuk sesi ini","tips":["tip 1","tip 2","tip 3"]}',
    "3. Dilarang memakai emoji atau janji hasil medis/waktu lomba pasti.",
  ].join("\n");
}

async function callGeminiTextProvider(options: {
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<string | null> {
  const model = process.env.LLM_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": options.apiKey,
    },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: options.systemPrompt }] },
      contents: [
        {
          role: "user",
          parts: [{ text: options.userPrompt }],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: options.temperature ?? 0.3,
      },
    }),
  });

  if (!response.ok) return null;
  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  return payload.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
}

async function callOpenAiCompatibleTextProvider(options: {
  apiKey: string;
  baseUrl: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  extraHeaders?: Record<string, string>;
}): Promise<string | null> {
  const response = await fetch(options.baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.apiKey}`,
      ...options.extraHeaders,
    },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({
      model: options.model,
      temperature: options.temperature ?? 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: options.systemPrompt },
        { role: "user", content: options.userPrompt },
      ],
    }),
  });

  if (!response.ok) return null;
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return payload.choices?.[0]?.message?.content ?? null;
}

const DEFAULT_MONTHLY_LLM_MAX_CALLS = 1_500;

/**
 * Enforces the monthly LLM cost budget ceiling (PRD Q3: <= Rp 15.000/month).
 * When exhausted or explicitly capped to 0 via env, falls back to deterministic templates.
 */
export function isMonthlyLlmBudgetExhausted(options?: {
  monthCallsUsed?: number;
  maxCallsEnv?: string;
  budgetExhaustedEnv?: string;
}): boolean {
  const flag = (
    options?.budgetExhaustedEnv ??
    process.env.LLM_BUDGET_EXHAUSTED ??
    ""
  )
    .trim()
    .toLowerCase();
  if (flag === "true" || flag === "1") {
    return true;
  }

  const rawMax = (
    options?.maxCallsEnv ??
    process.env.LLM_MONTHLY_MAX_CALLS ??
    ""
  ).trim();
  const parsedMax =
    rawMax.length > 0 ? Number(rawMax) : DEFAULT_MONTHLY_LLM_MAX_CALLS;
  const maxCalls =
    Number.isFinite(parsedMax) && parsedMax >= 0
      ? parsedMax
      : DEFAULT_MONTHLY_LLM_MAX_CALLS;

  const used = options?.monthCallsUsed ?? 0;
  return used >= maxCalls;
}

export type LlmProviderName = "gemini" | "groq" | "openrouter" | "generic";

/**
 * Enforces R10 / Bagian 8 provider privacy policy:
 * In multi-user mode (when CADENZA_OWNER_USER_ID is configured and caller is not owner),
 * unreviewed/forwarding providers (such as OpenRouter) are disabled by default
 * unless explicitly opted into LLM_REVIEWED_PROVIDERS.
 */
export function isProviderAllowedForAccount(options: {
  provider: LlmProviderName;
  userId?: string;
  ownerUserIdEnv?: string;
  reviewedProvidersEnv?: string;
}): boolean {
  const ownerId = (
    options.ownerUserIdEnv ??
    process.env.CADENZA_OWNER_USER_ID ??
    ""
  ).trim();
  const isOwner = !ownerId || options.userId === ownerId;
  if (isOwner) {
    return true;
  }

  const reviewedRaw = (
    options.reviewedProvidersEnv ??
    process.env.LLM_REVIEWED_PROVIDERS ??
    "gemini"
  ).trim();
  const allowedSet = new Set(
    reviewedRaw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  return allowedSet.has(options.provider);
}

/**
 * Shared KORA-compatible LLM provider cascade (Gemini -> Groq -> OpenRouter -> generic LLM_API_KEY).
 * Enforces monthly call budget and provider privacy allow-list. Never throws.
 */
export async function runConfiguredLlmTextCascade(options: {
  systemPrompt: string;
  userPrompt: string;
  userId?: string;
  monthCallsUsed?: number;
  temperature?: number;
}): Promise<string | null> {
  if (isMonthlyLlmBudgetExhausted({ monthCallsUsed: options.monthCallsUsed })) {
    return null;
  }

  const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const groqKey = (process.env.GROQ_API_KEY ?? "").trim();
  const openRouterKey = (process.env.OPENROUTER_API_KEY ?? "").trim();
  const genericKey = (process.env.LLM_API_KEY ?? "").trim();

  if (
    geminiKey.length > 0 &&
    isProviderAllowedForAccount({ provider: "gemini", userId: options.userId })
  ) {
    try {
      const res = await callGeminiTextProvider({
        apiKey: geminiKey,
        systemPrompt: options.systemPrompt,
        userPrompt: options.userPrompt,
        temperature: options.temperature,
      });
      if (res) return res;
    } catch {
      // Fall through cleanly to next provider in KORA cascade
    }
  }

  if (
    groqKey.length > 0 &&
    isProviderAllowedForAccount({ provider: "groq", userId: options.userId })
  ) {
    try {
      const res = await callOpenAiCompatibleTextProvider({
        apiKey: groqKey,
        baseUrl: "https://api.groq.com/openai/v1/chat/completions",
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        systemPrompt: options.systemPrompt,
        userPrompt: options.userPrompt,
        temperature: options.temperature,
      });
      if (res) return res;
    } catch {
      // Fall through cleanly
    }
  }

  if (
    openRouterKey.length > 0 &&
    isProviderAllowedForAccount({
      provider: "openrouter",
      userId: options.userId,
    })
  ) {
    try {
      const res = await callOpenAiCompatibleTextProvider({
        apiKey: openRouterKey,
        baseUrl: "https://openrouter.ai/api/v1/chat/completions",
        model: process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash",
        systemPrompt: options.systemPrompt,
        userPrompt: options.userPrompt,
        temperature: options.temperature,
        extraHeaders: {
          "X-Title": "Cadenza",
        },
      });
      if (res) return res;
    } catch {
      // Fall through cleanly
    }
  }

  if (
    genericKey.length > 0 &&
    isProviderAllowedForAccount({ provider: "generic", userId: options.userId })
  ) {
    try {
      if (genericKey.startsWith("AIza")) {
        return await callGeminiTextProvider({
          apiKey: genericKey,
          systemPrompt: options.systemPrompt,
          userPrompt: options.userPrompt,
          temperature: options.temperature,
        });
      }
      return await callOpenAiCompatibleTextProvider({
        apiKey: genericKey,
        baseUrl:
          process.env.LLM_BASE_URL ||
          "https://api.openai.com/v1/chat/completions",
        model: process.env.LLM_MODEL || "gpt-4o-mini",
        systemPrompt: options.systemPrompt,
        userPrompt: options.userPrompt,
        temperature: options.temperature,
      });
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Resolves KORA-compatible LLM provider cascade (Gemini -> Groq -> OpenRouter -> generic LLM_API_KEY).
 * Never throws: returns null if monthly budget is exhausted or no provider succeeds so deterministic templates take over.
 */
async function callConfiguredLlmCascade(
  context: SanitizedCoachContext,
  userId?: string,
): Promise<CoachExplanation | null> {
  const rawText = await runConfiguredLlmTextCascade({
    systemPrompt: buildSessionExplainSystemPrompt(),
    userPrompt: `Ringkasan sesi terstruktur (tanpa identitas & tanpa GPS):\n${JSON.stringify(context)}`,
    userId,
  });
  if (!rawText) return null;
  return parseAndSanitizeCoachJson(rawText);
}

export async function generateAndCacheSessionExplanation(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string;
  forceRefresh?: boolean;
}): Promise<{
  cached: boolean;
  source: "llm" | "template";
  explanation: CoachExplanation;
}> {
  const { supabase, userId, sessionId, forceRefresh = false } = options;

  const { data: sessionRow, error: sErr } = await supabase
    .from("sessions")
    .select(
      "id, plan_week_id, type, title, purpose, coach_note, tips, planned_distance_m, planned_duration_s, target_pace_low_s, target_pace_high_s, target_rpe",
    )
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (sErr || !sessionRow) {
    throw new Error("Sesi latihan tidak ditemukan.");
  }

  const existingTips = parseTipsJson(sessionRow.tips);
  if (
    !forceRefresh &&
    sessionRow.purpose &&
    sessionRow.coach_note &&
    existingTips.length >= 2
  ) {
    const cachedCheck = coachExplanationSchema.safeParse({
      purpose: sessionRow.purpose,
      coachNote: sessionRow.coach_note,
      tips: existingTips,
    });
    if (cachedCheck.success) {
      return {
        cached: true,
        source: "template",
        explanation: cachedCheck.data,
      };
    }
  }

  const [{ data: weekRow }, { data: goalRow }, { data: logRows }] =
    await Promise.all([
      supabase
        .from("plan_weeks")
        .select("week_index, phase, is_cutback")
        .eq("id", sessionRow.plan_week_id)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("goals")
        .select("distance_m")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      // Compliance Firewall SQL guard: explicitly exclude Strava-sourced logs at query level
      supabase
        .from("session_logs")
        .select("source, rpe, feeling, created_at")
        .eq("user_id", userId)
        .neq("source", "strava")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  const candidateLogs: RawCoachCandidateLog[] = (logRows ?? []).map((row) => ({
    sessionDate: row.created_at.slice(0, 10),
    source: row.source,
    rpe: row.rpe,
    feeling: row.feeling,
  }));

  const context = buildSanitizedCoachContext({
    sessionType: sessionRow.type as SessionType,
    sessionTitle: sessionRow.title,
    weekIndex: weekRow?.week_index ?? 1,
    phase: (weekRow?.phase ?? "base") as TrainingPhase,
    isCutback: weekRow?.is_cutback ?? false,
    plannedDistanceM: sessionRow.planned_distance_m,
    plannedDurationS: sessionRow.planned_duration_s,
    targetPaceLowS: sessionRow.target_pace_low_s,
    targetPaceHighS: sessionRow.target_pace_high_s,
    targetRpe: sessionRow.target_rpe,
    goalDistanceM: goalRow?.distance_m ?? null,
    recentLogs: candidateLogs,
  });

  const llmResult = await callConfiguredLlmCascade(context, userId);
  const source: "llm" | "template" = llmResult ? "llm" : "template";

  const finalExplanation =
    llmResult ?? generateFallbackCoachExplanation(context);

  // Cache explanation ONLY into qualitative columns — numeric load columns remain untouched
  await supabase
    .from("sessions")
    .update({
      purpose: finalExplanation.purpose,
      coach_note: finalExplanation.coachNote,
      tips: finalExplanation.tips,
    })
    .eq("id", sessionId)
    .eq("user_id", userId);

  return {
    cached: false,
    source,
    explanation: finalExplanation,
  };
}
