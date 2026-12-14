import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { buildRaceRecapStats } from "@/lib/training/progress-v5";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { fetchUserProgressBundle } from "@/services/progress.service";
import { IntervalsAutoSyncTrigger } from "@/components/integrations/intervals-auto-sync-trigger";
import { RaceRecapView } from "@/components/progress/race-recap-view";
import { AppShell } from "@/components/pwa/app-shell";
import { AppHeader } from "@/components/ui/app-header";

export const dynamic = "force-dynamic";

export default async function RaceRecapPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/progress/races");
  }

  const supabase = await createClient();
  const [progress, { data: intervalsRow }, { data: profile }] =
    await Promise.all([
      fetchUserProgressBundle(supabase, user.id),
      supabase
        .from("integrations")
        .select("id")
        .eq("user_id", user.id)
        .eq("provider", "intervals_icu")
        .eq("status", "active")
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("timezone")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

  const todayIso = getTodayIsoInTimezone(profile?.timezone ?? "Asia/Jakarta");
  const defaultPersonalRecords = [
    {
      distanceKey: "5K" as const,
      targetMeters: 5_000,
      bestTimeS: null,
      bestTimeLabel: "—",
      paceLabel: "—",
      achievedDateIso: null,
      sourceLabel: null,
      provider: null,
    },
    {
      distanceKey: "10K" as const,
      targetMeters: 10_000,
      bestTimeS: null,
      bestTimeLabel: "—",
      paceLabel: "—",
      achievedDateIso: null,
      sourceLabel: null,
      provider: null,
    },
    {
      distanceKey: "21K" as const,
      targetMeters: 21_097,
      bestTimeS: null,
      bestTimeLabel: "—",
      paceLabel: "—",
      achievedDateIso: null,
      sourceLabel: null,
      provider: null,
    },
  ];

  const raceReports = progress?.raceReports ?? [];
  const personalRecords = progress?.personalRecords ?? defaultPersonalRecords;
  const raceRecapStats =
    progress?.raceRecapStats ??
    buildRaceRecapStats(raceReports, personalRecords);
  const watchRaceCandidates = progress?.watchRaceCandidates ?? [];

  return (
    <AppShell>
      <IntervalsAutoSyncTrigger enabled={Boolean(intervalsRow)} />
      <AppHeader
        title="Rekap Lomba"
        subtitle="Riwayat event, rekor pribadi, dan perbandingan progres antar lomba"
      />
      <RaceRecapView
        raceReports={raceReports}
        raceRecapStats={raceRecapStats}
        watchRaceCandidates={watchRaceCandidates}
        personalRecords={personalRecords}
        todayIso={todayIso}
      />
    </AppShell>
  );
}
