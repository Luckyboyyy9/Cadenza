import { notFound, redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import {
  getSessionHeartRateTarget,
  predictRaceTimeRange,
  resolveTrainingZones,
} from "@/lib/training/zones";
import { fetchSessionDetailBundle } from "@/services/plan-view.service";
import { fetchCurrentDomicileWeather } from "@/services/weather.service";
import { IntervalsAutoSyncTrigger } from "@/components/integrations/intervals-auto-sync-trigger";
import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";
import { SessionDetailView } from "@/components/training/session-detail-view";

export const dynamic = "force-dynamic";

export default async function SessionDetailPage(props: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ log?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/plan");
  }

  const [{ sessionId }, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const supabase = await createClient();
  const [bundle, { data: intervalsRow }, { data: profileRow }] =
    await Promise.all([
      fetchSessionDetailBundle(supabase, user.id, sessionId),
      supabase
        .from("integrations")
        .select("id")
        .eq("user_id", user.id)
        .eq("provider", "intervals_icu")
        .eq("status", "active")
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("timezone, city_key")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

  if (!bundle) {
    notFound();
  }

  const currentWeather = await fetchCurrentDomicileWeather(
    profileRow?.timezone ?? "Asia/Jakarta",
    profileRow?.city_key ?? null,
  );

  const trainingZones = resolveTrainingZones({
    goal: bundle.goal
      ? {
          distanceM: bundle.goal.distanceM,
          targetTimeS: bundle.goal.targetTimeS ?? undefined,
        }
      : undefined,
    hrMax: bundle.userHr?.hrMax ?? undefined,
    hrRest: bundle.userHr?.hrRest ?? undefined,
    customHrZones: bundle.userHr?.hrZones,
    hrZonesSource: bundle.userHr?.hrZonesSource,
  });
  const hrTarget = getSessionHeartRateTarget(
    bundle.session.type,
    trainingZones,
  );

  // FR-51: Compute Road predicted finish time ONLY from vdot/recent_race (not goal target), and ONLY for Road <= 42 km
  let predictedExpectedS: number | null = null;
  if (
    bundle.goal?.surface !== "trail" &&
    bundle.session.type === "race" &&
    (bundle.session.plannedDistanceM ?? bundle.goal?.distanceM ?? 0) <=
      42_195 &&
    trainingZones.source === "vdot" &&
    trainingZones.vdot
  ) {
    const raceDistM =
      bundle.session.plannedDistanceM ?? bundle.goal?.distanceM ?? 10_000;
    const knownTimeS = Math.round(
      trainingZones.zones.threshold.slowSecPerKm * 5 * 0.94,
    );
    predictedExpectedS = predictRaceTimeRange({
      knownDistanceM: 5_000,
      knownTimeS,
      targetDistanceM: raceDistM,
    }).expectedTimeS;
  }

  return (
    <AppShell>
      <IntervalsAutoSyncTrigger enabled={Boolean(intervalsRow)} />
      <AppHeader title="Detail Sesi" />
      <SessionDetailView
        key={`${bundle.session.id}-${bundle.session.status}-${bundle.logs.length}`}
        userId={user.id}
        bundle={bundle}
        hrTarget={hrTarget}
        predictedExpectedS={predictedExpectedS}
        intervalsConnected={Boolean(intervalsRow)}
        currentWeather={currentWeather}
        initialOpenLog={searchParams.log === "1"}
      />
    </AppShell>
  );
}
