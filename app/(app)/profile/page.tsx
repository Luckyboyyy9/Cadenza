import Link from "next/link";
import { HeartPulse, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { createClient, getAuthenticatedUser } from "@/lib/db/server";
import { maskEmail } from "@/lib/auth/security";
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
import { TimezoneSelectorCard } from "@/components/profile/timezone-selector-card";
import { AppShell } from "@/components/pwa/app-shell";
import { InstallPromptCard } from "@/components/pwa/install-prompt-card";
import { NotificationPermissionCard } from "@/components/pwa/notification-permission-card";
import { AppHeader } from "@/components/ui/app-header";
import { BentoCard } from "@/components/ui/bento-card";
import { StickerChip } from "@/components/ui/sticker-chip";

export const dynamic = "force-dynamic";

export default async function ProfilePage(props: {
  searchParams: Promise<{
    strava?: string;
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

  return (
    <AppShell>
      <AppHeader
        title="Profil & Integrasi"
        subtitle="Kelola akun privat, notifikasi lari, dan koneksi smartwatch"
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <BentoCard className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck
                className="h-4 w-4 text-zone-easy-strong dark:text-zone-easy"
                aria-hidden="true"
              />
              <span>Sesi Aktif</span>
            </div>

            <div className="space-y-1 text-sm">
              <p className="text-muted">Email Terverifikasi</p>
              <p className="font-mono text-foreground">
                {user.email ? maskEmail(user.email) : "Tersembunyi"}
              </p>
            </div>

            <SignOutButton />
          </BentoCard>

          {searchParams.setupPassword === "1" ? (
            <PasswordSetupCard highlightSetup />
          ) : null}

          <TimezoneSelectorCard
            initialTimezone={profileRow?.timezone ?? "Asia/Jakarta"}
            initialCityKey={profileRow?.city_key ?? null}
          />

          <BentoCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <HeartPulse
                  className="h-4 w-4 text-zone-hard-strong dark:text-zone-hard"
                  aria-hidden="true"
                />
                <span>Zona Detak Jantung Jam Tangan</span>
              </div>
              <StickerChip variant="outline">
                {latestFitness?.hr_zones_source === "smartwatch_intervals"
                  ? "Intervals.icu"
                  : latestFitness?.hr_zones_source === "custom"
                    ? "Kustom Smartwatch"
                    : "Estimasi"}
              </StickerChip>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-border bg-surface-2 px-3 py-2">
                <p className="text-[11px] text-muted">Zona 2 · Santai</p>
                <p className="mt-0.5 font-mono font-bold text-foreground tabular-nums">
                  {hrZones.easy.minBpm}–{hrZones.easy.maxBpm} denyut/menit
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2 px-3 py-2">
                <p className="text-[11px] text-muted">Zona 3 · Stabil</p>
                <p className="mt-0.5 font-mono font-bold text-foreground tabular-nums">
                  {hrZones.marathon.minBpm}–{hrZones.marathon.maxBpm}{" "}
                  denyut/menit
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2 px-3 py-2">
                <p className="text-[11px] text-muted">Zona 4 · Tempo</p>
                <p className="mt-0.5 font-mono font-bold text-foreground tabular-nums">
                  {hrZones.threshold.minBpm}–{hrZones.threshold.maxBpm}{" "}
                  denyut/menit
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2 px-3 py-2">
                <p className="text-[11px] text-muted">Zona 5 · Cepat</p>
                <p className="mt-0.5 font-mono font-bold text-foreground tabular-nums">
                  {hrZones.interval.minBpm}–{hrZones.interval.maxBpm}{" "}
                  denyut/menit
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <span className="text-muted tabular-nums">
                Detak Maksimal {latestFitness?.hr_max ?? "—"} · Istirahat{" "}
                {latestFitness?.hr_rest ?? "—"}
              </span>
              <Link
                href="/onboarding"
                className="font-semibold text-primary hover:underline"
              >
                Sesuaikan Zona →
              </Link>
            </div>
            {zoneRecheck.shouldRecheck ? (
              <p className="rounded-xl border border-secondary/30 bg-surface-2 px-3 py-2 text-[11px] leading-relaxed text-foreground">
                {zoneRecheck.message}
              </p>
            ) : null}
          </BentoCard>

          <NotificationPermissionCard />
          <InstallPromptCard compact />
        </div>

        <div className="lg:col-span-7">
          <IntegrationsHub
            overview={overview}
            stravaServerConfigured={stravaConfig.configured}
            stravaQueryStatus={searchParams.strava}
            stravaImportedCount={Number(searchParams.imported ?? 0)}
            stravaMatchedCount={Number(searchParams.matched ?? 0)}
          />
        </div>
      </div>
    </AppShell>
  );
}
