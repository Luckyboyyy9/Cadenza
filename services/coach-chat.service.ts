import type { SupabaseClient } from "@supabase/supabase-js";
import {
  answerInteractiveCoachDeterministic,
  buildSanitizedInteractiveCoachContext,
  COACH_CHAT_RETENTION_DAYS,
  evaluateCoachSafetyIntent,
  MAX_COACH_CONTEXT_HISTORY_TURNS,
  parseAndSanitizeInteractiveCoachJson,
  sanitizeUserQuestion,
  type CoachChatTurn,
  type GroundingKind,
} from "@/lib/coach/interactive-coach";
import type { Database } from "@/lib/db/database.types";
import { addDaysIso, formatTimestampDateInTimezone } from "@/lib/training/date";
import { runConfiguredLlmTextCascade } from "@/services/coach.service";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { fetchActivePlanBundle } from "@/services/plan-view.service";

export interface CoachChatOverview {
  turns: CoachChatTurn[];
  retentionDays: number;
  dataPeriod: string;
  availableMetrics: string[];
  excludedStravaCount: number;
  hasActivePlan: boolean;
  focusedSession: {
    id: string;
    title: string;
    date: string;
  } | null;
}

function parseMetricsUsedJson(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string");
}

function mapChatRowToTurn(
  row: Database["public"]["Tables"]["coach_chat_messages"]["Row"],
): CoachChatTurn {
  const source: CoachChatTurn["source"] =
    row.source === "llm" ||
    row.source === "safety_guard" ||
    row.source === "template"
      ? row.source
      : "template";

  const groundingKind: GroundingKind =
    row.grounding_kind === "measured_data" ||
    row.grounding_kind === "insufficient_data" ||
    row.grounding_kind === "general_guidance" ||
    row.grounding_kind === "safety_guard"
      ? row.grounding_kind
      : "measured_data";

  return {
    id: row.id,
    role: row.role === "user" ? "user" : "assistant",
    content: row.content,
    source,
    groundingKind,
    dataPeriod: row.data_period,
    metricsUsed: parseMetricsUsedJson(row.metrics_used),
    sessionId: row.session_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

function buildInteractiveCoachSystemPrompt(): string {
  return [
    "Anda adalah Pelatih Lari AI Cadenza berbahasa Indonesia (sopan, ringkas, akurat secara fisiologi, bebas emotikon/emoji).",
    "PERATURAN KETAT KESELAMATAN & PRIVASI:",
    "1. Hanya gunakan fakta angka dari JSON konteks pengguna. DILARANG mengarang data yang tidak ada; jika data kurang, nyatakan data belum cukup.",
    "2. DILARANG memberikan diagnosis medis, resep obat, menyarankan tetap berlari saat nyeri/cedera, atau menjanjikan waktu finis lomba.",
    "3. Anda TIDAK dapat mengubah jadwal/database secara langsung; arahkan pengguna memakai tombol aksi tervalidasi di /plan jika perlu ubah jadwal.",
    "4. DILARANG memakai singkatan mentah seperti CTL, ATL, TSB, LTHR, VDOT, atau Mgg — pakai istilah ramah awam (Daya Tahan, Beban Mingguan, Kesiapan Tubuh, Skor Kebugaran Lari, Minggu).",
    "5. Kembalikan HANYA JSON valid:",
    '{"answer":"2-4 kalimat jawaban terstruktur dan jelas","metricsUsed":["Metrik 1","Metrik 2"],"groundingKind":"measured_data|insufficient_data|general_guidance"}',
  ].join("\n");
}

async function pruneExpiredChatTurns(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const nowIso = new Date().toISOString();
  await supabase
    .from("coach_chat_messages")
    .delete()
    .eq("user_id", userId)
    .lte("expires_at", nowIso);
}

async function loadPermittedCoachData(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId?: string | null;
}) {
  const { supabase, userId, sessionId } = options;
  const nowIso = new Date().toISOString();

  const [
    bundle,
    { data: profile },
    { data: fitness },
    { data: nonStravaActivities },
    { data: nonStravaLogs },
    { count: stravaActivityCount },
    { count: stravaLogCount },
    { data: historyRows },
  ] = await Promise.all([
    fetchActivePlanBundle(supabase, userId),
    supabase
      .from("profiles")
      .select("timezone")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("fitness_snapshots")
      .select(
        "weekly_km_4w, longest_run_m, hr_max, hr_rest, resting_hr_latest, hrv_rmssd, sleep_secs, vdot",
      )
      .eq("user_id", userId)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Compliance Firewall SQL guard: never fetch Strava-sourced activities for Coach
    supabase
      .from("activities")
      .select(
        "provider, started_at, distance_m, moving_time_s, avg_hr, elevation_m, aerobic_decoupling_pct",
      )
      .eq("user_id", userId)
      .neq("provider", "strava")
      .order("started_at", { ascending: false })
      .limit(24),
    // Compliance Firewall SQL guard: never fetch Strava logs or free-text `notes`
    supabase
      .from("session_logs")
      .select("source, rpe, feeling, created_at")
      .eq("user_id", userId)
      .neq("source", "strava")
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("activities")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("provider", "strava"),
    supabase
      .from("session_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("source", "strava"),
    supabase
      .from("coach_chat_messages")
      .select("*")
      .eq("user_id", userId)
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: true })
      .limit(60),
  ]);

  const timezone = bundle?.timezone ?? profile?.timezone ?? "Asia/Jakarta";
  const todayIso = getTodayIsoInTimezone(timezone);
  const cutoff28Iso = addDaysIso(todayIso, -28);

  const focusedRaw =
    sessionId && bundle
      ? (bundle.sessions.find((s) => s.id === sessionId) ?? null)
      : null;

  let activePlanPayload: Parameters<
    typeof buildSanitizedInteractiveCoachContext
  >[0]["activePlan"] = null;
  let nextSessionPayload: Parameters<
    typeof buildSanitizedInteractiveCoachContext
  >[0]["nextSession"] = null;

  if (bundle) {
    const activeWeek =
      bundle.weeks.find((w) =>
        bundle.sessions.some(
          (s) => s.planWeekId === w.id && s.date === todayIso,
        ),
      ) ??
      bundle.weeks.find((w) =>
        bundle.sessions.some(
          (s) => s.planWeekId === w.id && s.date >= todayIso,
        ),
      ) ??
      bundle.weeks[bundle.weeks.length - 1] ??
      null;

    const scheduledRunsToDate = bundle.sessions.filter(
      (s) =>
        s.date <= todayIso &&
        s.type !== "rest" &&
        s.type !== "strength" &&
        s.type !== "mobility",
    );
    const completedRuns = scheduledRunsToDate.filter(
      (s) => s.status === "completed",
    ).length;

    const nextScheduled =
      bundle.sessions
        .filter(
          (s) =>
            s.date >= todayIso && s.status === "scheduled" && s.type !== "rest",
        )
        .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

    if (nextScheduled) {
      nextSessionPayload = {
        title: nextScheduled.title,
        date: nextScheduled.date,
        type: nextScheduled.type,
        plannedDistanceM: nextScheduled.plannedDistanceM,
      };
    }

    activePlanPayload = {
      startDate: bundle.plan.startDate,
      endDate: bundle.plan.endDate,
      currentWeekIndex: activeWeek?.weekIndex ?? 1,
      totalWeeks: bundle.weeks.length,
      currentPhase: activeWeek?.phase ?? "base",
      isCutbackWeek: activeWeek?.isCutback ?? false,
      weeklyTargetKm: activeWeek?.targetKm ?? 0,
      adherencePct:
        scheduledRunsToDate.length > 0
          ? Math.round((completedRuns / scheduledRunsToDate.length) * 100)
          : null,
      completedRuns,
      totalPlannedRuns: scheduledRunsToDate.length,
    };
  }

  const filteredActivities = (nonStravaActivities ?? [])
    .filter(
      (row) =>
        formatTimestampDateInTimezone(row.started_at, timezone) >= cutoff28Iso,
    )
    .map((row) => ({
      provider: row.provider,
      startedAtIso: row.started_at,
      distanceM: row.distance_m,
      movingTimeS: row.moving_time_s,
      avgHr: row.avg_hr,
      elevationM: row.elevation_m,
      aerobicDecouplingPct:
        row.aerobic_decoupling_pct !== null
          ? Number(row.aerobic_decoupling_pct)
          : null,
    }));

  const historyTurns = (historyRows ?? []).map(mapChatRowToTurn);

  const sanitized = buildSanitizedInteractiveCoachContext({
    todayIso,
    timezone,
    goal: bundle?.goal
      ? {
          eventName: bundle.goal.eventName,
          distanceM: bundle.goal.distanceM,
          raceDate: bundle.goal.raceDate,
          surface: bundle.goal.surface,
          targetTimeS: bundle.goal.targetTimeS,
        }
      : null,
    activePlan: activePlanPayload,
    focusedSession: focusedRaw
      ? {
          id: focusedRaw.id,
          title: focusedRaw.title,
          date: focusedRaw.date,
          type: focusedRaw.type,
          plannedDistanceM: focusedRaw.plannedDistanceM,
          plannedDurationS: focusedRaw.plannedDurationS,
          targetPaceLowS: focusedRaw.targetPaceLowS,
          targetPaceHighS: focusedRaw.targetPaceHighS,
          targetRpe: focusedRaw.targetRpe,
          status: focusedRaw.status,
        }
      : null,
    nextSession: nextSessionPayload,
    fitnessSnapshot: fitness
      ? {
          weeklyKm4w: Number(fitness.weekly_km_4w ?? 0),
          longestRunM: fitness.longest_run_m ?? 0,
          hrMax: fitness.hr_max,
          hrRest: fitness.hr_rest,
          restingHrLatest: fitness.resting_hr_latest,
          hrvRmssd:
            fitness.hrv_rmssd !== null ? Number(fitness.hrv_rmssd) : null,
          sleepSecs: fitness.sleep_secs,
          vdot: fitness.vdot !== null ? Number(fitness.vdot) : null,
        }
      : null,
    activities: filteredActivities,
    recentLogs: (nonStravaLogs ?? []).map((row) => ({
      sessionDate: row.created_at.slice(0, 10),
      source: row.source,
      rpe: row.rpe,
      feeling: row.feeling,
    })),
    historyTurns: historyTurns
      .slice(-MAX_COACH_CONTEXT_HISTORY_TURNS)
      .map((t) => ({ role: t.role, content: t.content })),
  });

  const excludedStravaCount =
    sanitized.excludedStravaCount +
    (stravaActivityCount ?? 0) +
    (stravaLogCount ?? 0);

  return {
    historyTurns,
    context: sanitized.context,
    excludedStravaCount,
    hasActivePlan: Boolean(bundle),
    focusedSessionMeta: focusedRaw
      ? {
          id: focusedRaw.id,
          title: focusedRaw.title,
          date: focusedRaw.date,
        }
      : null,
  };
}

export async function fetchCoachChatState(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId?: string | null;
}): Promise<CoachChatOverview> {
  await pruneExpiredChatTurns(options.supabase, options.userId);
  const data = await loadPermittedCoachData(options);

  return {
    turns: data.historyTurns,
    retentionDays: COACH_CHAT_RETENTION_DAYS,
    dataPeriod: data.context.dataPeriod,
    availableMetrics: data.context.availableMetrics,
    excludedStravaCount: data.excludedStravaCount,
    hasActivePlan: data.hasActivePlan,
    focusedSession: data.focusedSessionMeta,
  };
}

export async function sendCoachChatTurn(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
  message: string;
  sessionId?: string | null;
}): Promise<{
  userTurn: CoachChatTurn;
  assistantTurn: CoachChatTurn;
  excludedStravaCount: number;
}> {
  await pruneExpiredChatTurns(options.supabase, options.userId);
  const cleanedMessage = sanitizeUserQuestion(options.message);
  if (cleanedMessage.length < 2) {
    throw new Error("Pertanyaan minimal berisi 2 karakter.");
  }

  const safetyCheck = evaluateCoachSafetyIntent(cleanedMessage);
  const loaded = await loadPermittedCoachData({
    supabase: options.supabase,
    userId: options.userId,
    sessionId: options.sessionId,
  });

  let assistantContent: string;
  let assistantSource: CoachChatTurn["source"];
  let groundingKind: GroundingKind;
  let dataPeriod: string;
  let metricsUsed: string[];

  if (safetyCheck.blocked && safetyCheck.response) {
    assistantContent = safetyCheck.response.answer;
    assistantSource = "safety_guard";
    groundingKind = "safety_guard";
    dataPeriod = safetyCheck.response.dataPeriod;
    metricsUsed = safetyCheck.response.metricsUsed;
  } else {
    const monthStartIso = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`;
    const { count: monthLlmCount } = await options.supabase
      .from("coach_chat_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", options.userId)
      .eq("role", "assistant")
      .eq("source", "llm")
      .gte("created_at", monthStartIso);

    const rawLlmText = await runConfiguredLlmTextCascade({
      systemPrompt: buildInteractiveCoachSystemPrompt(),
      userPrompt: [
        `Pertanyaan pengguna: ${cleanedMessage}`,
        `Konteks terstruktur (bebas identitas, bebas GPS, dan bebas data Strava):\n${JSON.stringify(loaded.context)}`,
      ].join("\n\n"),
      userId: options.userId,
      monthCallsUsed: monthLlmCount ?? 0,
      temperature: 0.25,
    });

    const parsedLlm = rawLlmText
      ? parseAndSanitizeInteractiveCoachJson(rawLlmText)
      : null;

    if (parsedLlm) {
      assistantContent = parsedLlm.answer;
      assistantSource = "llm";
      groundingKind = parsedLlm.groundingKind;
      dataPeriod = loaded.context.dataPeriod;
      metricsUsed =
        parsedLlm.metricsUsed.length > 0
          ? parsedLlm.metricsUsed
          : loaded.context.availableMetrics.slice(0, 4);
    } else {
      const deterministic = answerInteractiveCoachDeterministic({
        question: cleanedMessage,
        context: loaded.context,
      });
      assistantContent = deterministic.answer;
      assistantSource = "template";
      groundingKind = deterministic.groundingKind;
      dataPeriod = deterministic.dataPeriod;
      metricsUsed = deterministic.metricsUsed;
    }
  }

  const expiresAtIso = new Date(
    Date.now() + COACH_CHAT_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  const verifiedSessionId = loaded.focusedSessionMeta?.id ?? null;

  const { data: insertedUser, error: uErr } = await options.supabase
    .from("coach_chat_messages")
    .insert({
      user_id: options.userId,
      role: "user",
      content: cleanedMessage,
      source: "template",
      grounding_kind: "measured_data",
      data_period: dataPeriod,
      metrics_used: [],
      session_id: verifiedSessionId,
      expires_at: expiresAtIso,
    })
    .select("*")
    .single();

  if (uErr || !insertedUser) {
    throw new Error("Gagal menyimpan pertanyaan percakapan.");
  }

  const { data: insertedAssistant, error: aErr } = await options.supabase
    .from("coach_chat_messages")
    .insert({
      user_id: options.userId,
      role: "assistant",
      content: assistantContent,
      source: assistantSource,
      grounding_kind: groundingKind,
      data_period: dataPeriod,
      metrics_used: metricsUsed,
      session_id: verifiedSessionId,
      expires_at: expiresAtIso,
    })
    .select("*")
    .single();

  if (aErr || !insertedAssistant) {
    throw new Error("Gagal menyimpan jawaban Coach.");
  }

  return {
    userTurn: mapChatRowToTurn(insertedUser),
    assistantTurn: mapChatRowToTurn(insertedAssistant),
    excludedStravaCount: loaded.excludedStravaCount,
  };
}

export async function clearCoachChatHistory(options: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<{ deletedCount: number }> {
  const { data, error } = await options.supabase
    .from("coach_chat_messages")
    .delete()
    .eq("user_id", options.userId)
    .select("id");

  if (error) {
    throw new Error("Gagal menghapus riwayat percakapan Coach.");
  }

  return {
    deletedCount: data?.length ?? 0,
  };
}
