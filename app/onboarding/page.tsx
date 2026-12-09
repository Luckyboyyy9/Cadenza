import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { addDaysIso } from "@/lib/training/date";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/onboarding");
  }

  const supabase = await createClient();

  const [{ data: profile }, { data: existingPlan }] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("plans")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(1)
      .maybeSingle(),
  ]);

  const todayIso = getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");
  const minRaceDateIso = addDaysIso(todayIso, 14);
  const defaultRaceDateIso = addDaysIso(todayIso, 70);

  return (
    <OnboardingWizard
      todayIso={todayIso}
      minRaceDateIso={minRaceDateIso}
      defaultRaceDateIso={defaultRaceDateIso}
      hasExistingPlan={Boolean(existingPlan)}
    />
  );
}
