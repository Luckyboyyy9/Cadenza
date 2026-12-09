import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, TrendingUp } from "lucide-react";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { maybeAutoSyncIntervalsOnVisit } from "@/services/intervals-sync.service";
import { fetchUserProgressBundle } from "@/services/progress.service";
import { AppShell } from "@/components/pwa/app-shell";
import { ProgressDashboard } from "@/components/progress/progress-dashboard";
import { AppHeader } from "@/components/ui/app-header";
import { BentoCard } from "@/components/ui/bento-card";
import { BottomNav } from "@/components/ui/bottom-nav";
import { Button } from "@/components/ui/button";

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
        subtitle="Volume mingguan, efisiensi pace & detak jantung, serta prediksi lomba"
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
        <BentoCard variant="accent" className="space-y-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-on-primary">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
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

      <BottomNav activePath="/progress" />
    </AppShell>
  );
}
