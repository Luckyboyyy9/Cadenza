import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { maskEmail } from "@/lib/auth/security";
import { getFitbitConfig } from "@/lib/integrations/fitbit/client";
import { getStravaConfig } from "@/lib/integrations/strava/client";
import {
  computeHeartRateZones,
  parseCustomHeartRateZones,
  shouldSuggestZoneRecheck,
} from "@/lib/training/zones";
import { getTodayIsoInTimezone } from "@/services/onboarding.service";
import { fetchIntegrationOverview } from "@/services/activity-import.service";
import { PasswordSetupCard } from "@/components/auth/password-setup-card";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { IntegrationsHub } from "@/components/integrations/integrations-hub";
import { IntervalsAutoSyncTrigger } from "@/components/integrations/intervals-auto-sync-trigger";
import { TimezoneSelectorCard } from "@/components/profile/timezone-selector-card";
import { AppShell } from "@/components/pwa/app-shell";
import { InstallPromptCard } from "@/components/pwa/install-prompt-card";
import { NotificationPermissionCard } from "@/components/pwa/notification-permission-card";
import { AppHeader } from "@/components/ui/app-header";
import { CalloutNote } from "@/components/ui/callout-note";
import { MetricRowList } from "@/components/ui/metric-row-list";

export const dynamic = "force-dynamic";

export default async function ProfilePage(props: {
  searchParams: Promise<{
    strava?: string;
    fitbit?: string;
    imported?: string;
    matched?: string;
    setupPassword?: string;
  }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login?redirect=/profile");
  }

  const searchParams = await props.searchParams;
  const supabase = await createClient();
  const [overview, { data: latestFitness }, { data: profileRow }] =
    await Promise.all([
      fetchIntegrationOverview(supabase, user.id),
      supabase
        .from("fitness_snapshots")
        .select("hr_max, hr_rest, hr_zones, hr_zones_source, captured_at")
        .eq("user_id", user.id)
        .order("captured_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("timezone, city_key")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
  const stravaConfig = getStravaConfig();
  const fitbitConfig = getFitbitConfig();
  const zoneRecheck = shouldSuggestZoneRecheck({
    latestCapturedAtIso: latestFitness?.captured_at,
    todayIso: getTodayIsoInTimezone(profileRow?.timezone ?? "Asia/Jakarta"),
    hrZonesSource:
      latestFitness?.hr_zones_source === "smartwatch_intervals" ||
      latestFitness?.hr_zones_source === "custom"
        ? latestFitness.hr_zones_source
        : "estimated",
  });

  const hrZones =
    parseCustomHeartRateZones(latestFitness?.hr_zones) ??
    computeHeartRateZones({
      hrMax: latestFitness?.hr_max ?? undefined,
      hrRest: latestFitness?.hr_rest ?? undefined,
    }).zones;

  const zoneSourceLabel =
    latestFitness?.hr_zones_source === "smartwatch_intervals"
      ? "Intervals.icu"
      : latestFitness?.hr_zones_source === "custom"
        ? "Kustom Smartwatch"
        : "Estimasi";
  const zoneRows = [
    { label: "Zona 2 · Santai", range: hrZones.easy },
    { label: "Zona 3 · Stabil", range: hrZones.marathon },
    { label: "Zona 4 · Tempo", range: hrZones.threshold },
    { label: "Zona 5 · Cepat", range: hrZones.interval },
  ];

  return (
    <AppShell>
      <IntervalsAutoSyncTrigger enabled={overview.intervalsConnected} />
      <AppHeader
        title="Profil & Integrasi"
        subtitle="Hubungkan jam tangan dan atur pengingat lari"
      />

      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="divide-y divide-border lg:col-span-5 [&>*]:py-6 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
          {searchParams.setupPassword === "1" ? (
            <div>
              <PasswordSetupCard highlightSetup />
            </div>
          ) : null}

          <section aria-label="Zona detak jantung">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-bold tracking-tight text-foreground">
                Zona Detak Jantung
              </h2>
              <span className="text-xs text-muted">
                Sumber: {zoneSourceLabel}
              </span>
            </div>

            <MetricRowList
              className="mt-3 border-t border-border"
              rows={zoneRows.map((row) => ({
                id: row.label,
                label: row.label,
                value: `${row.range.minBpm}–${row.range.maxBpm} denyut/menit`,
              }))}
            />

            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted tabular-nums">
                Detak Maksimal {latestFitness?.hr_max ?? "—"} · Istirahat{" "}
                {latestFitness?.hr_rest ?? "—"}
              </span>
              <Link
                href="/onboarding"
                className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              >
                <span>Sesuaikan Zona</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            {zoneRecheck.shouldRecheck ? (
              <CalloutNote tone="accent" className="mt-1 text-foreground">
                {zoneRecheck.message}
              </CalloutNote>
            ) : null}
          </section>

          <div>
            <TimezoneSelectorCard
              initialTimezone={profileRow?.timezone ?? "Asia/Jakarta"}
              initialCityKey={profileRow?.city_key ?? null}
            />
          </div>

          <div>
            <NotificationPermissionCard />
          </div>

          <div>
            <InstallPromptCard compact />
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <span>
              Masuk sebagai{" "}
              <span className="font-semibold text-foreground">
                {user.email ? maskEmail(user.email) : "Tersembunyi"}
              </span>
            </span>
            <SignOutButton />
          </footer>
        </div>

        <div className="lg:col-span-7">
          <IntegrationsHub
            overview={overview}
            timezone={profileRow?.timezone ?? "Asia/Jakarta"}
            stravaServerConfigured={stravaConfig.configured}
            stravaQueryStatus={searchParams.strava}
            fitbitServerConfigured={fitbitConfig.configured}
            fitbitQueryStatus={searchParams.fitbit}
            stravaImportedCount={Number(searchParams.imported ?? 0)}
            stravaMatchedCount={Number(searchParams.matched ?? 0)}
          />
        </div>
      </div>
    </AppShell>
  );
}
