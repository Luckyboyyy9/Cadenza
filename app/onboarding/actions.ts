"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  onboardingPayloadSchema,
  type OnboardingPlanSummary,
} from "@/lib/training/onboarding-schema";
import {
  getTodayIsoInTimezone,
  persistOnboardingPlan,
  previewOnboardingPlan,
} from "@/services/onboarding.service";

export type PreviewActionState =
  | { ok: true; summary: OnboardingPlanSummary; todayIso: string }
  | { ok: false; error: string };

export async function previewOnboardingPlanAction(
  rawPayload: unknown,
): Promise<PreviewActionState> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      ok: false,
      error: "Sesi kamu berakhir. Silakan masuk kembali.",
    };
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, min_run_distance_m, min_long_run_distance_m")
    .eq("user_id", user.id)
    .maybeSingle();

  const todayIso = getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");
  const distanceFloors =
    profile?.min_run_distance_m != null ||
    profile?.min_long_run_distance_m != null
      ? {
          ...(typeof profile?.min_run_distance_m === "number"
            ? { minRunDistanceM: profile.min_run_distance_m }
            : {}),
          ...(typeof profile?.min_long_run_distance_m === "number"
            ? { minLongRunDistanceM: profile.min_long_run_distance_m }
            : {}),
        }
      : undefined;

  try {
    const { summary } = previewOnboardingPlan(
      rawPayload,
      todayIso,
      distanceFloors,
    );
    return { ok: true, summary, todayIso };
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyusun pratinjau rencana latihan.";
    return { ok: false, error: message };
  }
}

export type CompleteActionResult = { ok: false; error: string } | undefined;

export async function completeOnboardingAction(
  rawPayload: unknown,
): Promise<CompleteActionResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/onboarding");
  }

  const parsed = onboardingPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first?.message ?? "Data onboarding belum lengkap.",
    };
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, min_run_distance_m, min_long_run_distance_m")
    .eq("user_id", user.id)
    .maybeSingle();

  const todayIso = getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");
  const distanceFloors =
    profile?.min_run_distance_m != null ||
    profile?.min_long_run_distance_m != null
      ? {
          ...(typeof profile?.min_run_distance_m === "number"
            ? { minRunDistanceM: profile.min_run_distance_m }
            : {}),
          ...(typeof profile?.min_long_run_distance_m === "number"
            ? { minLongRunDistanceM: profile.min_long_run_distance_m }
            : {}),
        }
      : undefined;

  try {
    await persistOnboardingPlan({
      supabase,
      userId: user.id,
      payload: parsed.data,
      todayIso,
      distanceFloors,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyimpan rencana latihan. Coba beberapa saat lagi.";
    return { ok: false, error: message };
  }

  revalidatePath("/today");
  revalidatePath("/plan");
  revalidatePath("/profile");
  redirect("/today?onboarding=success");
}
