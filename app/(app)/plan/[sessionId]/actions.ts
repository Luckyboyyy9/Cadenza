"use server";

import { revalidatePath } from "next/cache";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  quickCompleteSchema,
  rescheduleSessionSchema,
  swapSessionsSchema,
} from "@/lib/training/session-actions";
import {
  completeSessionQuick,
  logSessionManual,
  rescheduleSessionValidated,
  skipSessionWithRecalculation,
  swapSessionsValidated,
} from "@/services/session-mutation.service";

export type SessionActionResult =
  { ok: true; message: string } | { ok: false; error: string };

function revalidatePlanRoutes(sessionId: string) {
  revalidatePath("/today");
  revalidatePath("/plan");
  revalidatePath(`/plan/${sessionId}`);
}

export async function quickCompleteAction(
  sessionId: string,
): Promise<SessionActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Sesi login berakhir. Silakan masuk ulang." };
  }

  const parsed = quickCompleteSchema.safeParse({ sessionId });
  if (!parsed.success) {
    return { ok: false, error: "ID sesi tidak valid." };
  }

  try {
    const supabase = await createClient();
    await completeSessionQuick({
      supabase,
      userId: user.id,
      sessionId: parsed.data.sessionId,
    });
    revalidatePlanRoutes(parsed.data.sessionId);
    return { ok: true, message: "Kelar! Sesi sudah ditandai selesai." };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menyelesaikan sesi.",
    };
  }
}

export async function logSessionManualAction(
  sessionId: string,
  payload: unknown,
): Promise<SessionActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Sesi login berakhir. Silakan masuk ulang." };
  }

  const idParsed = quickCompleteSchema.safeParse({ sessionId });
  if (!idParsed.success) {
    return { ok: false, error: "ID sesi tidak valid." };
  }

  try {
    const supabase = await createClient();
    await logSessionManual({
      supabase,
      userId: user.id,
      sessionId: idParsed.data.sessionId,
      rawInput: payload,
    });
    revalidatePlanRoutes(idParsed.data.sessionId);
    return { ok: true, message: "Catatan sesi manual tersimpan." };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menyimpan catatan.",
    };
  }
}

export async function skipSessionAction(
  sessionId: string,
): Promise<SessionActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Sesi login berakhir. Silakan masuk ulang." };
  }

  const parsed = quickCompleteSchema.safeParse({ sessionId });
  if (!parsed.success) {
    return { ok: false, error: "ID sesi tidak valid." };
  }

  try {
    const supabase = await createClient();
    await skipSessionWithRecalculation({
      supabase,
      userId: user.id,
      sessionId: parsed.data.sessionId,
    });
    revalidatePlanRoutes(parsed.data.sessionId);
    return {
      ok: true,
      message: "Sesi dilewati tanpa menambah beban hari lain.",
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal melewati sesi.",
    };
  }
}

export async function rescheduleSessionAction(
  sessionId: string,
  targetDate: string,
): Promise<SessionActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Sesi login berakhir. Silakan masuk ulang." };
  }

  const parsed = rescheduleSessionSchema.safeParse({ sessionId, targetDate });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Tanggal tidak valid.",
    };
  }

  try {
    const supabase = await createClient();
    await rescheduleSessionValidated({
      supabase,
      userId: user.id,
      sessionId: parsed.data.sessionId,
      targetDate: parsed.data.targetDate,
    });
    revalidatePlanRoutes(parsed.data.sessionId);
    return { ok: true, message: "Jadwal sesi berhasil dipindahkan." };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Gagal memindahkan jadwal sesi.",
    };
  }
}

export async function swapSessionsAction(
  sessionAId: string,
  sessionBId: string,
): Promise<SessionActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false, error: "Sesi login berakhir. Silakan masuk ulang." };
  }

  const parsed = swapSessionsSchema.safeParse({ sessionAId, sessionBId });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Pilihan sesi tidak valid.",
    };
  }

  try {
    const supabase = await createClient();
    await swapSessionsValidated({
      supabase,
      userId: user.id,
      sessionAId: parsed.data.sessionAId,
      sessionBId: parsed.data.sessionBId,
    });
    revalidatePlanRoutes(parsed.data.sessionAId);
    revalidatePath(`/plan/${parsed.data.sessionBId}`);
    return { ok: true, message: "Kedua sesi berhasil bertukar hari." };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menukar sesi.",
    };
  }
}
