import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { fetchUserProgressBundle } from "@/services/progress.service";
import { IntervalsAutoSyncTrigger } from "@/components/integrations/intervals-auto-sync-trigger";
import { AppShell } from "@/components/pwa/app-shell";
import { ProgressDashboard } from "@/components/progress/progress-dashboard";
import { AppHeader } from "@/components/ui/app-header";
import { EmptyPlanHero } from "@/components/training/empty-plan-hero";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/progress");
  }

  const supabase = await createClient();
  const [progress, { data: intervalsRow }] = await Promise.all([
    fetchUserProgressBundle(supabase, user.id),
    supabase
      .from("integrations")
      .select("id")
      .eq("user_id", user.id)
      .eq("provider", "intervals_icu")
      .eq("status", "active")
      .maybeSingle(),
  ]);

  return (
    <AppShell>
      <IntervalsAutoSyncTrigger enabled={Boolean(intervalsRow)} />
      <AppHeader
        title="Progres"
        subtitle="Ringkasan jarak lari, detak jantung, kondisi tubuh, dan perkiraan waktu lomba"
      />

      {progress ? (
        <ProgressDashboard progress={progress} />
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
