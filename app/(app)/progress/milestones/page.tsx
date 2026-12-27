import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { fetchPersonalMilestonesBundle } from "@/services/progress.service";
import { MilestonesView } from "@/components/progress/milestones-view";
import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";

export const dynamic = "force-dynamic";

export default async function ProgressMilestonesPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/progress/milestones");
  }

  const supabase = await createClient();
  const data = await fetchPersonalMilestonesBundle(supabase, user.id);
  const todayIso = getTodayIsoInTimezone(data.timezone);

  return (
    <AppShell>
      <AppHeader
        title="Pencapaian Pribadi"
        subtitle="Perjalanan historis dari lari pertama hingga rekor jarak dan waktu Anda"
      />
      <MilestonesView
        visible={data.visible}
        hidden={data.hidden}
        activitiesForLink={data.activitiesForLink}
        todayIso={todayIso}
        raceCount={data.raceCount}
      />
    </AppShell>
  );
}
