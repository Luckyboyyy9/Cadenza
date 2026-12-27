import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { fetchActivePlanBundle } from "@/services/plan-view.service";
import { fetchPendingAdaptation } from "@/services/adaptation.service";
import { resolveTrainingZones } from "@/lib/training/zones";
import { AppShell } from "@/components/pwa/app-shell";
import { PlanOfflineSync } from "@/components/pwa/plan-offline-sync";
import { AppHeader } from "@/components/ui/app-header";
import { Toaster } from "@/components/ui/toast";
import { AdaptationBanner } from "@/components/training/adaptation-banner";
import { EmptyPlanHero } from "@/components/training/empty-plan-hero";
import { PlanCalendar } from "@/components/training/plan-calendar";
import { IntervalsAutoSyncTrigger } from "@/components/integrations/intervals-auto-sync-trigger";

export const dynamic = "force-dynamic";

export default async function PlanPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/plan");
  }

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
  const pendingAdaptation = bundle
    ? await fetchPendingAdaptation(supabase, user.id, bundle.plan.id)
    : null;
  const trainingZones = bundle
    ? resolveTrainingZones({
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
      })
    : null;

  return (
    <AppShell>
      <IntervalsAutoSyncTrigger enabled={Boolean(intervalsRow)} />
      <AppHeader
        title={TRAINING_UI_COPY.plan.pageTitle}
        subtitle={
          bundle
            ? `${bundle.weeks.length} minggu terstruktur · versi ${bundle.plan.version}`
            : undefined
        }
      />

      {bundle ? (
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
            <Toaster />
            {pendingAdaptation ? (
              <AdaptationBanner adaptation={pendingAdaptation} />
            ) : null}
            <PlanCalendar
              todayIso={bundle.todayIso}
              timezone={bundle.timezone}
              weeks={bundle.weeks}
              sessions={bundle.sessions}
              logs={bundle.logs}
              calendarActivities={bundle.activities ?? []}
              raceDate={bundle.goal?.raceDate ?? null}
              trainingZones={trainingZones}
              goalMeta={
                bundle.goal
                  ? {
                      distanceM: bundle.goal.distanceM,
                      targetTimeS: bundle.goal.targetTimeS,
                      surface: bundle.goal.surface,
                      eventName: bundle.goal.eventName,
                      elevationGainM: bundle.goal.elevationGainM,
                      maxAltitudeM: bundle.goal.maxAltitudeM,
                      secondaryRaces: bundle.goal.secondaryRaces,
                      planStartDate: bundle.plan.startDate,
                      planEndDate: bundle.plan.endDate,
                      totalWeeks: bundle.weeks.length,
                    }
                  : null
              }
            />
          </div>
        </>
      ) : (
        <EmptyPlanHero
          title={TRAINING_UI_COPY.today.emptyTitle}
          description={TRAINING_UI_COPY.today.emptyBody}
          ctaLabel={TRAINING_UI_COPY.today.emptyCta}
        />
      )}
    </AppShell>
  );
}
