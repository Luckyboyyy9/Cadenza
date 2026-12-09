import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { maybeAutoSyncIntervalsOnVisit } from "@/services/intervals-sync.service";
import { fetchUserProgressBundle } from "@/services/progress.service";
import { AppShell } from "@/components/pwa/app-shell";
import { ProgressDashboard } from "@/components/progress/progress-dashboard";
import { AppHeader } from "@/components/ui/app-header";
import { BottomNav } from "@/components/ui/bottom-nav";
import { EmptyPlanHero } from "@/components/training/empty-plan-hero";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/progress");
  }

  const supabase = await createClient();
  const autoSync = await maybeAutoSyncIntervalsOnVisit({
    supabase,
    userId: user.id,
  });
  const progress = await fetchUserProgressBundle(supabase, user.id);

  return (
    <AppShell>
      <AppHeader
        title="Progres"
        subtitle="Ringkasan jarak lari, detak jantung, kondisi tubuh, dan perkiraan waktu lomba"
      />

      {autoSync.newlyImportedCount > 0 ? (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-2xl border border-zone-easy bg-surface px-4 py-3 text-xs text-foreground shadow-sm"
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
            otomatis masuk dari smartwatch &amp; grafik diperbarui.
          </span>
        </div>
      ) : null}

      {progress ? (
        <ProgressDashboard progress={progress} />
      ) : (
        <EmptyPlanHero
          title={TRAINING_UI_COPY.today.emptyTitle}
          description={TRAINING_UI_COPY.today.emptyBody}
          ctaLabel={TRAINING_UI_COPY.today.emptyCta}
        />
      )}

      <BottomNav activePath="/progress" />
    </AppShell>
  );
}
