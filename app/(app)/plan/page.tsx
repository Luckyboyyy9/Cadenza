import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Calendar } from "lucide-react";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { fetchActivePlanBundle } from "@/services/plan-view.service";
import { fetchPendingAdaptation } from "@/services/adaptation.service";
import { AppShell } from "@/components/pwa/app-shell";
import { PlanOfflineSync } from "@/components/pwa/plan-offline-sync";
import { AppHeader } from "@/components/ui/app-header";
import { BentoCard } from "@/components/ui/bento-card";
import { BottomNav } from "@/components/ui/bottom-nav";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toast";
import { AdaptationBanner } from "@/components/training/adaptation-banner";
import { PlanCalendar } from "@/components/training/plan-calendar";

export const dynamic = "force-dynamic";

export default async function PlanPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/plan");
  }

  const supabase = await createClient();
  const bundle = await fetchActivePlanBundle(supabase, user.id);
  const pendingAdaptation = bundle
    ? await fetchPendingAdaptation(supabase, user.id, bundle.plan.id)
    : null;

  return (
    <AppShell>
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
              weeks={bundle.weeks}
              sessions={bundle.sessions}
              logs={bundle.logs}
              raceDate={bundle.goal?.raceDate ?? null}
            />
          </div>
        </>
      ) : (
        <BentoCard variant="accent" className="space-y-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-volt text-ink ring-1 ring-ink/15">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-foreground">
              {TRAINING_UI_COPY.today.emptyTitle}
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              {TRAINING_UI_COPY.today.emptyBody}
            </p>
          </div>
          <Link href="/onboarding" className="block">
            <Button type="button" variant="primary" size="lg" className="gap-2">
              <span>{TRAINING_UI_COPY.today.emptyCta}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </BentoCard>
      )}

      <BottomNav activePath="/plan" />
    </AppShell>
  );
}
