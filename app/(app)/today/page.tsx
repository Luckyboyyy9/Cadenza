import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { redirect } from "next/navigation";
import { INTEGRATIONS_UI_COPY } from "@/lib/i18n/integrations";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import {
  buildTodayDashboard,
  isRunningSessionType,
} from "@/lib/training/dashboard";
import { diffDaysIso } from "@/lib/training/date";
import {
  buildSessionAutoReview,
  type SessionAutoReview,
} from "@/lib/training/progress";
import {
  getSessionHeartRateTarget,
  resolveTrainingZones,
  shouldSuggestZoneRecheck,
} from "@/lib/training/zones";
import { fetchActivePlanBundle } from "@/services/plan-view.service";
import { fetchPendingAdaptation } from "@/services/adaptation.service";
import {
  fetchOptimalRunningWindow,
  fetchRunWeatherContext,
} from "@/services/weather.service";
import { IntervalsAutoSyncTrigger } from "@/components/integrations/intervals-auto-sync-trigger";
import { AppShell } from "@/components/pwa/app-shell";
import { InstallPromptCard } from "@/components/pwa/install-prompt-card";
import { NotificationPermissionCard } from "@/components/pwa/notification-permission-card";
import { PlanOfflineSync } from "@/components/pwa/plan-offline-sync";
import { AppHeader } from "@/components/ui/app-header";
import { AdaptationBanner } from "@/components/training/adaptation-banner";
import { EmptyPlanHero } from "@/components/training/empty-plan-hero";
import { TodayBento } from "@/components/training/today-bento";

export const dynamic = "force-dynamic";

export default async function TodayPage(props: {
  searchParams: Promise<{ onboarding?: string; shortcut?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/today");
  }

  const searchParams = await props.searchParams;
  const supabase = await createClient();
  const [bundle, { data: intervalsRow }] = await Promise.all([
    fetchActivePlanBundle(supabase, user.id),
    supabase
      .from("integrations")
      .select("id")
      .eq("user_id", user.id)
      .eq("provider", "intervals_icu")
      .eq("status", "active")
      .maybeSingle(),
  ]);

  let optimalRunWindow = null;
  let pendingAdaptation = null;
  let syncedActivitiesCount = 0;
  let syncedTotalKm = 0;
  let watchConnected = Boolean(intervalsRow);

  if (bundle) {
    [optimalRunWindow, pendingAdaptation] = await Promise.all([
      fetchOptimalRunningWindow(bundle.timezone, bundle.cityKey),
      fetchPendingAdaptation(supabase, user.id, bundle.plan.id),
    ]);
  } else {
    const [{ data: actRows }, { data: intRows }] = await Promise.all([
      supabase.from("activities").select("distance_m").eq("user_id", user.id),
      supabase
        .from("integrations")
        .select("id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .limit(1),
    ]);
    syncedActivitiesCount = (actRows ?? []).length;
    syncedTotalKm =
      Math.round(
        ((actRows ?? []).reduce((sum, r) => sum + r.distance_m, 0) / 1000) * 10,
      ) / 10;
    watchConnected = (intRows ?? []).length > 0;
  }
  const copy = TRAINING_UI_COPY.today;
  const dashboard = bundle
    ? buildTodayDashboard({
        weeks: bundle.weeks,
        sessions: bundle.sessions,
        logs: bundle.logs,
        raceDate: bundle.goal?.raceDate ?? null,
        todayIso: bundle.todayIso,
      })
    : null;

  if (searchParams.shortcut === "log" && dashboard?.todaySession) {
    redirect(`/plan/${dashboard.todaySession.id}?log=1`);
  }

  const todayHrTarget =
    bundle && dashboard?.todaySession
      ? getSessionHeartRateTarget(
          dashboard.todaySession.type,
          resolveTrainingZones({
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
          }),
        )
      : null;

  const upcomingRaceSession = bundle
    ? (bundle.sessions.find(
        (s) =>
          s.type === "race" &&
          s.date >= bundle.todayIso &&
          diffDaysIso(bundle.todayIso, s.date) <= 14,
      ) ?? null)
    : null;

  let todayAutoReview: SessionAutoReview | null = null;
  let todayVerifiedByWatch: {
    providerLabel: string;
    distanceM: number;
    movingTimeS: number;
    avgHr: number | null;
  } | null = null;

  if (
    bundle &&
    dashboard?.todaySession &&
    isRunningSessionType(dashboard.todaySession.type)
  ) {
    const { data: matchedAct } = await supabase
      .from("activities")
      .select(
        "provider, distance_m, moving_time_s, avg_hr, aerobic_decoupling_pct, started_at",
      )
      .eq("user_id", user.id)
      .eq("matched_session_id", dashboard.todaySession.id)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (matchedAct) {
      const weatherContext = await fetchRunWeatherContext({
        startedAtIso: matchedAct.started_at,
        timezone: bundle.timezone,
        cityKey: bundle.cityKey,
      }).catch(() => null);

      todayAutoReview = buildSessionAutoReview({
        sessionType: dashboard.todaySession.type,
        plannedDistanceM: dashboard.todaySession.plannedDistanceM,
        targetPaceLowS: dashboard.todaySession.targetPaceLowS,
        targetPaceHighS: dashboard.todaySession.targetPaceHighS,
        targetHr: todayHrTarget,
        weatherContext,
        activity: {
          distanceM: matchedAct.distance_m,
          movingTimeS: matchedAct.moving_time_s,
          avgHr: matchedAct.avg_hr,
          aerobicDecouplingPct:
            matchedAct.aerobic_decoupling_pct !== null
              ? Number(matchedAct.aerobic_decoupling_pct)
              : null,
        },
      });
      todayVerifiedByWatch = {
        providerLabel:
          INTEGRATIONS_UI_COPY.providerLabels[matchedAct.provider] ??
          matchedAct.provider,
        distanceM: matchedAct.distance_m,
        movingTimeS: matchedAct.moving_time_s,
        avgHr: matchedAct.avg_hr,
      };
    }
  }

  return (
    <AppShell>
      <IntervalsAutoSyncTrigger enabled={Boolean(intervalsRow)} />
      <AppHeader
        title={copy.pageTitle}
        subtitle={
          dashboard
            ? `Minggu ke-${dashboard.currentWeek?.weekIndex ?? 1} program aktif`
            : undefined
        }
      />

      {bundle && dashboard ? (
        <>
          <PlanOfflineSync
            userId={user.id}
            todayIso={bundle.todayIso}
            raceDate={bundle.goal?.raceDate ?? null}
            weeks={bundle.weeks}
            sessions={bundle.sessions}
            logs={bundle.logs}
          />
          <div className="space-y-4">
            {pendingAdaptation ? (
              <AdaptationBanner adaptation={pendingAdaptation} />
            ) : null}
            <TodayBento
              dashboard={dashboard}
              todayHrTarget={todayHrTarget}
              hrZonesSource={bundle.userHr?.hrZonesSource}
              morningWellness={bundle.morningWellness}
              raceDate={bundle.goal?.raceDate ?? null}
              todayIso={bundle.todayIso}
              optimalRunWindow={optimalRunWindow}
              zoneRecheck={
                bundle
                  ? shouldSuggestZoneRecheck({
                      latestCapturedAtIso: bundle.userHr?.capturedAt,
                      todayIso: bundle.todayIso,
                      hrZonesSource: bundle.userHr?.hrZonesSource,
                    })
                  : undefined
              }
              showOnboardingSuccess={searchParams.onboarding === "success"}
              upcomingRaceHref={
                upcomingRaceSession ? `/plan/${upcomingRaceSession.id}` : null
              }
              upcomingRaceTitle={upcomingRaceSession?.title ?? null}
              intervalsConnected={Boolean(intervalsRow)}
              todayAutoReview={todayAutoReview}
              todayVerifiedByWatch={todayVerifiedByWatch}
            />
            <NotificationPermissionCard compact />
            <InstallPromptCard />
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <EmptyPlanHero
            title={copy.emptyTitle}
            description={copy.emptyBody}
            ctaLabel={copy.emptyCta}
            syncedActivitiesCount={syncedActivitiesCount}
            syncedTotalKm={syncedTotalKm}
            watchConnected={watchConnected}
          />
          <InstallPromptCard />
        </div>
      )}
    </AppShell>
  );
}
