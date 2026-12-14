import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { addDaysIso } from "@/lib/training/date";
import {
  estimateRealisticHrMax,
  parseCustomHeartRateZones,
} from "@/lib/training/zones";
import { ensureIntervalsHrZonesSynced } from "@/services/intervals-sync.service";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import type { HrZonesSource } from "@/types/training";
import {
  OnboardingWizard,
  type OnboardingWatchDefaults,
} from "@/components/onboarding/onboarding-wizard";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/onboarding");
  }

  const supabase = await createClient();

  const [
    { data: profile },
    { data: existingPlan },
    { data: initialFitness },
    { data: recentActivities },
    { data: activeIntervals },
  ] = await Promise.all([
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
    supabase
      .from("fitness_snapshots")
      .select(
        "hr_max, hr_rest, hr_zones, hr_zones_source, previous_longest_run_m",
      )
      .eq("user_id", user.id)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("activities")
      .select("started_at, distance_m, moving_time_s, avg_hr")
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(30),
    supabase
      .from("integrations")
      .select("id")
      .eq("user_id", user.id)
      .eq("provider", "intervals_icu")
      .eq("status", "active")
      .maybeSingle(),
  ]);

  let latestFitness = initialFitness;
  if (
    activeIntervals &&
    (!latestFitness?.hr_zones || latestFitness.hr_zones_source === "estimated")
  ) {
    await ensureIntervalsHrZonesSynced({ supabase, userId: user.id });
    const { data: refreshed } = await supabase
      .from("fitness_snapshots")
      .select(
        "hr_max, hr_rest, hr_zones, hr_zones_source, previous_longest_run_m",
      )
      .eq("user_id", user.id)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (refreshed) {
      latestFitness = refreshed;
    }
  }

  const todayIso = getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");
  const minRaceDateIso = addDaysIso(todayIso, 14);
  const defaultRaceDateIso = addDaysIso(todayIso, 70);

  const parsedCustomHrZones = parseCustomHeartRateZones(
    latestFitness?.hr_zones,
  );
  const hrZonesSource =
    latestFitness?.hr_zones_source === "smartwatch_intervals" ||
    latestFitness?.hr_zones_source === "custom"
      ? (latestFitness.hr_zones_source as HrZonesSource)
      : undefined;

  let watchDefaults: OnboardingWatchDefaults | undefined;
  const runs = recentActivities ?? [];
  if (runs.length > 0) {
    const cutoff28Iso = addDaysIso(todayIso, -28);
    const recent28 = runs.filter(
      (r) => r.started_at.slice(0, 10) >= cutoff28Iso,
    );
    const total28Km = recent28.reduce((sum, r) => sum + r.distance_m / 1000, 0);
    const weeklyKm4w =
      total28Km > 0
        ? Math.min(100, Math.max(5, Math.round(total28Km / 4)))
        : undefined;
    const longestRunM = runs.reduce((max, r) => Math.max(max, r.distance_m), 0);
    const longestRunKm =
      longestRunM >= 1_000
        ? Math.min(42, Math.max(2, Math.round(longestRunM / 1000)))
        : undefined;

    const validPaces = runs
      .filter((r) => r.distance_m >= 1_000 && r.moving_time_s >= 180)
      .map((r) => Math.round(r.moving_time_s / (r.distance_m / 1000)))
      .filter((sec) => sec >= 240 && sec <= 780)
      .sort((a, b) => a - b);

    const easyPaceRaw =
      validPaces.length > 0
        ? validPaces[
            Math.min(
              validPaces.length - 1,
              Math.floor(validPaces.length * 0.65),
            )
          ]
        : undefined;
    const easyPaceSecPerKm =
      typeof easyPaceRaw === "number"
        ? Math.min(660, Math.max(300, Math.round(easyPaceRaw / 15) * 15))
        : undefined;

    const estimatedHrMax =
      latestFitness?.hr_max ??
      estimateRealisticHrMax(runs.map((r) => r.avg_hr));

    watchDefaults = {
      syncedRunCount: runs.length,
      weeklyKm4w,
      longestRunKm,
      previousLongestRunM: Math.max(
        longestRunM,
        latestFitness?.previous_longest_run_m ?? 0,
      ),
      hrMax: estimatedHrMax,
      hrRest: latestFitness?.hr_rest ?? undefined,
      customHrZones: parsedCustomHrZones,
      hrZonesSource,
      easyPaceSecPerKm,
    };
  } else if (
    latestFitness?.hr_max ||
    latestFitness?.hr_rest ||
    parsedCustomHrZones
  ) {
    watchDefaults = {
      syncedRunCount: 0,
      hrMax: latestFitness?.hr_max ?? undefined,
      hrRest: latestFitness?.hr_rest ?? undefined,
      customHrZones: parsedCustomHrZones,
      hrZonesSource,
    };
  }

  return (
    <OnboardingWizard
      todayIso={todayIso}
      minRaceDateIso={minRaceDateIso}
      defaultRaceDateIso={defaultRaceDateIso}
      hasExistingPlan={Boolean(existingPlan)}
      watchDefaults={watchDefaults}
    />
  );
}
