import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { fetchWorkoutComparisonBundle } from "@/services/progress.service";
import { WorkoutCompareView } from "@/components/progress/workout-compare-view";
import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";

export const dynamic = "force-dynamic";

export default async function ProgressComparePage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/progress/compare");
  }

  const params = await searchParams;
  const supabase = await createClient();
  const data = await fetchWorkoutComparisonBundle(supabase, user.id);

  return (
    <AppShell>
      <AppHeader
        title="Bandingkan Dua Sesi"
        subtitle="Bandingkan pace, detak jantung, cadence, dan split antar sesi latihan"
      />
      <WorkoutCompareView
        candidates={data.candidates}
        initialA={params.a ?? null}
        initialB={params.b ?? null}
      />
    </AppShell>
  );
}
