import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { TRAINING_UI_COPY } from "@/lib/i18n/training-ui";
import { fetchRacePrepBundle } from "@/services/plan-view.service";
import { AppShell } from "@/components/pwa/app-shell";
import { EmptyPlanHero } from "@/components/training/empty-plan-hero";
import { RacePrepView } from "@/components/training/race-prep-view";
import { AppHeader } from "@/components/ui/app-header";

export const dynamic = "force-dynamic";

export default async function PlanRacesPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/plan/races");
  }

  const supabase = await createClient();
  const data = await fetchRacePrepBundle(supabase, user.id);

  return (
    <AppShell>
      <AppHeader
        title="Countdown & Persiapan Lomba"
        subtitle="Pantau kesiapan latihan, jadwal pengurangan beban, checklist perlengkapan, dan strategi hari lomba"
      />

      {data ? (
        <RacePrepView goalId={data.goalId} races={data.races} />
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
