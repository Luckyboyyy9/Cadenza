import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, Compass } from "lucide-react";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { buildTodayDashboard } from "@/lib/training/dashboard";
import { fetchActivePlanBundle } from "@/services/plan-view.service";
import { fetchPendingAdaptation } from "@/services/adaptation.service";
import { maybeAutoSyncIntervalsOnVisit } from "@/services/intervals-sync.service";
import { AppShell } from "@/components/pwa/app-shell";
import { InstallPromptCard } from "@/components/pwa/install-prompt-card";
import { NotificationPermissionCard } from "@/components/pwa/notification-permission-card";
import { PlanOfflineSync } from "@/components/pwa/plan-offline-sync";
import { AppHeader } from "@/components/ui/app-header";
import { BentoCard } from "@/components/ui/bento-card";
import { BottomNav } from "@/components/ui/bottom-nav";
import { Button } from "@/components/ui/button";
import { AdaptationBanner } from "@/components/training/adaptation-banner";
import { TodayBento } from "@/components/training/today-bento";

export const dynamic = "force-dynamic";

export default async function TodayPage(props: {
  searchParams: Promise<{ onboarding?: string }>;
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
              showOnboardingSuccess={searchParams.onboarding === "success"}
            />
            <NotificationPermissionCard compact />
            <InstallPromptCard />
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <BentoCard variant="accent" className="space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-volt text-ink ring-1 ring-ink/15">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold text-foreground">
                {copy.emptyTitle}
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                {copy.emptyBody}
              </p>
            </div>
            <Link href="/onboarding" className="block">
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="gap-2"
              >
                <span>{copy.emptyCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </BentoCard>
          <InstallPromptCard />
        </div>
      )}

      <BottomNav activePath="/today" />
    </AppShell>
  );
}
