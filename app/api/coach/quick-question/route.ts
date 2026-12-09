import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  answerQuickCoachQuestionDeterministic,
  QUICK_COACH_QUESTIONS,
  type QuickCoachQuestionKey,
} from "@/lib/coach/quick-questions";
import { PHASE_LABELS } from "@/lib/i18n/training-ui";
import { addDaysIso } from "@/lib/training/date";
import { validateSessionReschedule } from "@/lib/training/session-actions";
import {
  getSessionHeartRateTarget,
  resolveTrainingZones,
} from "@/lib/training/zones";
import { fetchPlanValidationContext } from "@/services/plan-view.service";

const quickQuestionSchema = z.object({
  sessionId: z.string().uuid(),
  questionKey: z.enum(
    QUICK_COACH_QUESTIONS.map((q) => q.key) as [
      QuickCoachQuestionKey,
      ...QuickCoachQuestionKey[],
    ],
  ),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi login diperlukan." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = quickQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pilih pertanyaan cepat yang tersedia." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const ctx = await fetchPlanValidationContext(supabase, user.id);
  if (!ctx) {
    return NextResponse.json(
      { error: "Rencana aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  const session = ctx.bundle.sessions.find(
    (s) => s.id === parsed.data.sessionId,
  );
  if (!session) {
    return NextResponse.json(
      { error: "Sesi latihan tidak ditemukan." },
      { status: 404 },
    );
  }

  const week = ctx.bundle.weeks.find((w) => w.id === session.planWeekId);
  const phaseLabel = week
    ? (PHASE_LABELS[week.phase] ?? week.phase)
    : "blok ini";

  const trainingZones = resolveTrainingZones({
    goal: ctx.bundle.goal
      ? {
          distanceM: ctx.bundle.goal.distanceM,
          targetTimeS: ctx.bundle.goal.targetTimeS ?? undefined,
        }
      : undefined,
    hrMax: ctx.bundle.userHr?.hrMax ?? undefined,
    hrRest: ctx.bundle.userHr?.hrRest ?? undefined,
    customHrZones: ctx.bundle.userHr?.hrZones,
    hrZonesSource: ctx.bundle.userHr?.hrZonesSource,
  });

  const hrTarget = getSessionHeartRateTarget(session.type, trainingZones);

  const moveTomorrowCheck =
    parsed.data.questionKey === "can_move_tomorrow"
      ? validateSessionReschedule({
          weeks: ctx.bundle.weeks,
          sessions: ctx.bundle.sessions,
          sessionId: session.id,
          targetDate: addDaysIso(session.date, 1),
          planMeta: {
            startDate: ctx.bundle.plan.startDate,
            endDate: ctx.bundle.plan.endDate,
            generatorVersion: ctx.bundle.plan.generatorVersion,
            zones: ctx.zones,
            level: ctx.level,
          },
          input: ctx.input,
        })
      : { allowed: true };

  const result = answerQuickCoachQuestionDeterministic({
    questionKey: parsed.data.questionKey,
    session,
    hrTarget,
    moveTomorrowCheck,
    phaseLabel,
  });

  return NextResponse.json({
    ok: true,
    ...result,
  });
}
