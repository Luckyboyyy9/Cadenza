import { CheckCircle2 } from "lucide-react";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { redirect } from "next/navigation";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { buildTodayDashboard } from "@/lib/training/dashboard";
import { diffDaysIso } from "@/lib/training/date";
import {
  getSessionHeartRateTarget,
  resolveTrainingZones,
} from "@/lib/training/zones";
import { fetchActivePlanBundle } from "@/services/plan-view.service";
import { fetchPendingAdaptation } from "@/services/adaptation.service";
import { maybeAutoSyncIntervalsOnVisit } from "@/services/intervals-sync.service";
import { fetchOptimalRunningWindow } from "@/services/weather.service";
import { shouldSuggestZoneRecheck } from "@/lib/training/zones";
import { AppShell } from "@/components/pwa/app-shell";
import { InstallPromptCard } from "@/components/pwa/install-prompt-card";
import { NotificationPermissionCard } from "@/components/pwa/notification-permission-card";
import { PlanOfflineSync } from "@/components/pwa/plan-offline-sync";
import { AppHeader } from "@/components/ui/app-header";
import { BottomNav } from "@/components/ui/bottom-nav";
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
  const autoSync = await maybeAutoSyncIntervalsOnVisit({
    supabase,
    userId: user.id,
  });
  const bundle = await fetchActivePlanBundle(supabase, user.id);
  const [{ data: profileRow }, { data: latestFitnessRow }] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone, city_key")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("fitness_snapshots")
      .select("captured_at")
      .eq("user_id", user.id)
      .order("captured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const optimalRunWindow = await fetchOptimalRunningWindow(
    profileRow?.timezone ?? "Asia/Jakarta",
    profileRow?.city_key ?? null,
  );
  let syncedActivitiesCount = 0;
  let syncedTotalKm = 0;
  let watchConnected = false;

  if (!bundle) {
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
  const pendingAdaptation = bundle
    ? await fetchPendingAdaptation(supabase, user.id, bundle.plan.id)
    : null;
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

  return (
    <AppShell>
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
            {autoSync.newlyImportedCount > 0 ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-2xl border border-zone-easy bg-surface px-4 py-3 text-xs text-foreground shadow-sm"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                  aria-hidden="true"
                />
                <span>
                  Hasil lari baru
                  {autoSync.latestNewDistanceM
                    ? ` (${(autoSync.latestNewDistanceM / 1000).toFixed(1).replace(".", ",")} km)`
                    : ""}{" "}
                  otomatis disinkronkan dari smartwatch!
                  {autoSync.latestMatchedTitle
                    ? ` Cocok ke sesi ${autoSync.latestMatchedTitle}.`
                    : ""}
                </span>
              </div>
            ) : null}
            {pendingAdaptation ? (
              <AdaptationBanner adaptation={pendingAdaptation} />
            ) : null}
            <TodayBento
              dashboard={dashboard}
              todayHrTarget={todayHrTarget}
              hrZonesSource={bundle.userHr?.hrZonesSource}
              raceDate={bundle.goal?.raceDate ?? null}
              todayIso={bundle.todayIso}
              optimalRunWindow={optimalRunWindow}
              zoneRecheck={
                bundle
                  ? shouldSuggestZoneRecheck({
                      latestCapturedAtIso: latestFitnessRow?.captured_at,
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

      <BottomNav activePath="/today" />
    </AppShell>
  );
}
