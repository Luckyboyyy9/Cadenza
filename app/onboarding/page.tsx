import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { addDaysIso, formatTimestampDateInTimezone } from "@/lib/training/date";
import {
  computePersonalRecords,
  type RaceActivityWithRaw,
} from "@/lib/training/progress-v5";
import {
  estimateRealisticHrMax,
  parseCustomHeartRateZones,
} from "@/lib/training/zones";
import { ensureIntervalsHrZonesSynced } from "@/services/intervals-sync.service";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { parseRawActivityMeta } from "@/services/progress.service";
import type { HrZonesSource } from "@/types/training";
import {
  OnboardingWizard,
  type DetectedPersonalRecord,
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
      .select(
        "id, provider, matched_session_id, started_at, distance_m, moving_time_s, avg_hr, elevation_m, trimp, aerobic_decoupling_pct, raw",
      )
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(500),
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

  const timezone = profile?.timezone ?? "Asia/Jakarta";
  const todayIso = getTodayIsoInTimezone(timezone);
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
    const cutoff30Iso = addDaysIso(todayIso, -30);
    const tz = profile?.timezone ?? "Asia/Jakarta";
    const recent28 = runs.filter(
      (r) => formatTimestampDateInTimezone(r.started_at, tz) >= cutoff28Iso,
    );
    const recent30Days = runs.filter(
      (r) => formatTimestampDateInTimezone(r.started_at, tz) >= cutoff30Iso,
    );
    const total28Km = recent28.reduce((sum, r) => sum + r.distance_m / 1000, 0);
    const weeklyKm4w =
      total28Km > 0
        ? Math.min(100, Math.max(5, Math.round(total28Km / 4)))
        : undefined;
    const longestRecent30M = recent30Days.reduce(
      (max, r) => Math.max(max, r.distance_m),
      0,
    );
    const allTimeLongestRunM = runs.reduce(
      (max, r) => Math.max(max, r.distance_m),
      0,
    );
    const longestRunKmSourceM =
      longestRecent30M >= 1_000 ? longestRecent30M : allTimeLongestRunM;
    const longestRunKm =
      longestRunKmSourceM >= 1_000
        ? Math.min(42, Math.max(2, Math.round(longestRunKmSourceM / 1000)))
        : undefined;

    const validPaces = runs
      .slice(0, 30)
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
      estimateRealisticHrMax(runs.slice(0, 30).map((r) => r.avg_hr));

    const enrichedForPr: RaceActivityWithRaw[] = runs.map((a) => {
      const meta = parseRawActivityMeta(a.raw);
      return {
        id: a.id,
        provider: a.provider,
        matchedSessionId: a.matched_session_id,
        startedAt: a.started_at,
        distanceM: a.distance_m,
        movingTimeS: a.moving_time_s,
        avgHr: a.avg_hr,
        elevationM: a.elevation_m,
        trimp: a.trimp !== null ? Number(a.trimp) : null,
        aerobicDecouplingPct:
          a.aerobic_decoupling_pct !== null
            ? Number(a.aerobic_decoupling_pct)
            : null,
        telemetrySummary: meta.telemetrySummary,
        isRaceFlag: meta.isRaceFlag,
      };
    });

    const personalRecords = computePersonalRecords({
      activities: enrichedForPr,
      timezone,
    });
    const detectedPersonalRecords: DetectedPersonalRecord[] = [];
    for (const pr of personalRecords) {
      if (pr.bestTimeS === null) continue;
      const preset =
        pr.distanceKey === "5K"
          ? "5k"
          : pr.distanceKey === "10K"
            ? "10k"
            : pr.distanceKey === "21K"
              ? "21k"
              : null;
      if (!preset) continue;
      detectedPersonalRecords.push({
        preset,
        label: pr.distanceKey,
        timeS: pr.bestTimeS,
        timeLabel: pr.bestTimeLabel,
        achievedDateIso: pr.achievedDateIso,
      });
    }
    const preferredOrder: Array<"10k" | "5k" | "21k"> = ["10k", "5k", "21k"];
    const defaultPr = preferredOrder
      .map((key) => detectedPersonalRecords.find((item) => item.preset === key))
      .find((item): item is DetectedPersonalRecord => Boolean(item));

    watchDefaults = {
      syncedRunCount: runs.length,
      weeklyKm4w,
      longestRunKm,
      previousLongestRunM: Math.max(
        allTimeLongestRunM,
        latestFitness?.previous_longest_run_m ?? 0,
      ),
      hrMax: estimatedHrMax,
      hrRest: latestFitness?.hr_rest ?? undefined,
      customHrZones: parsedCustomHrZones,
      hrZonesSource,
      easyPaceSecPerKm,
      detectedPersonalRecords:
        detectedPersonalRecords.length > 0
          ? detectedPersonalRecords
          : undefined,
      defaultBenchmark: defaultPr
        ? { preset: defaultPr.preset, timeS: defaultPr.timeS }
        : undefined,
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
