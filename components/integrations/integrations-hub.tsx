"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileUp,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlink,
  Watch,
} from "lucide-react";
import { formatTimestampDateInTimezone } from "@/lib/training/date";
import { INTEGRATIONS_UI_COPY } from "@/lib/i18n/integrations";
import { buildWatchEcosystemStatuses } from "@/lib/integrations/providers";
import {
  formatDurationMinutesId,
  formatIsoDateShortId,
  formatMetersAsKmId,
} from "@/lib/i18n/training-ui";
import type { IntegrationOverviewData } from "@/services/activity-import.service";
import { Button } from "@/components/ui/button";
import { CalloutNote } from "@/components/ui/callout-note";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { Input } from "@/components/ui/input";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Toaster, toast } from "@/components/ui/toast";
import { ActivityImportSheet } from "./activity-import-sheet";

interface IntegrationsHubProps {
  overview: IntegrationOverviewData;
  timezone?: string;
  stravaServerConfigured: boolean;
  stravaQueryStatus?: string;
  fitbitServerConfigured?: boolean;
  fitbitQueryStatus?: string;
  stravaImportedCount?: number;
  stravaMatchedCount?: number;
}

export function IntegrationsHub({
  overview,
  timezone = "Asia/Jakarta",
  stravaServerConfigured,
  stravaQueryStatus,
  fitbitServerConfigured = false,
  fitbitQueryStatus,
  stravaImportedCount = 0,
  stravaMatchedCount = 0,
}: IntegrationsHubProps) {
  const router = useRouter();
  const copy = INTEGRATIONS_UI_COPY;

  const [importOpen, setImportOpen] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);
  const [freshWatchToken, setFreshWatchToken] = React.useState<string | null>(
    null,
  );
  const [copiedToken, setCopiedToken] = React.useState(false);
  const [intervalsApiKey, setIntervalsApiKey] = React.useState("");
  const [intervalsAthleteId, setIntervalsAthleteId] = React.useState("");

  const stravaBannerHandledRef = React.useRef(false);
  React.useEffect(() => {
    if (!stravaQueryStatus || stravaBannerHandledRef.current) return;
    stravaBannerHandledRef.current = true;
    if (stravaQueryStatus === "connected") {
      toast.success(
        copy.strava.connectedToast(stravaImportedCount, stravaMatchedCount),
      );
    } else if (stravaQueryStatus === "not_configured") {
      toast.info(copy.strava.notConfiguredNotice);
    } else if (copy.strava.errorMessages[stravaQueryStatus]) {
      toast.error(copy.strava.errorMessages[stravaQueryStatus]);
    }
  }, [stravaQueryStatus, stravaImportedCount, stravaMatchedCount, copy.strava]);

  const fitbitBannerHandledRef = React.useRef(false);
  React.useEffect(() => {
    if (!fitbitQueryStatus || fitbitBannerHandledRef.current) return;
    fitbitBannerHandledRef.current = true;
    if (fitbitQueryStatus === "connected") {
      toast.success(
        copy.fitbit.connectedToast(stravaImportedCount, stravaMatchedCount),
      );
    } else if (fitbitQueryStatus === "not_configured") {
      toast.info(copy.fitbit.notConfiguredNotice);
    } else if (copy.fitbit.errorMessages[fitbitQueryStatus]) {
      toast.error(copy.fitbit.errorMessages[fitbitQueryStatus]);
    }
  }, [fitbitQueryStatus, stravaImportedCount, stravaMatchedCount, copy.fitbit]);

  const ecosystemProviders = React.useMemo(
    () =>
      buildWatchEcosystemStatuses(overview, {
        stravaConfigured: stravaServerConfigured,
        fitbitConfigured: fitbitServerConfigured,
      }),
    [overview, stravaServerConfigured, fitbitServerConfigured],
  );

  const handleFitbitSync = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const res = await fetch("/api/integrations/fitbit/sync", {
        method: "POST",
      });
      const data = (await res.json()) as {
        importedCount?: number;
        matchedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menyinkronkan Fitbit.");
        return;
      }
      toast.success(
        `Sync Fitbit selesai: ${data.importedCount ?? 0} aktivitas baru (${data.matchedCount ?? 0} cocok).`,
      );
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleFitbitDisconnect = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const res = await fetch("/api/integrations/fitbit/disconnect", {
        method: "POST",
      });
      if (!res.ok) {
        toast.error("Gagal memutus koneksi Fitbit.");
        return;
      }
      toast.success(
        "Koneksi Fitbit diputuskan. Riwayat lari terdahulu tetap tersimpan.",
      );
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleStravaSync = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const res = await fetch("/api/integrations/strava/sync", {
        method: "POST",
      });
      const data = (await res.json()) as {
        importedCount?: number;
        matchedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menyinkronkan Strava.");
        return;
      }
      toast.success(
        `Sync selesai: ${data.importedCount ?? 0} aktivitas (${data.matchedCount ?? 0} cocok).`,
      );
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleStravaDisconnect = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const res = await fetch("/api/integrations/strava/disconnect", {
        method: "POST",
      });
      if (!res.ok) {
        toast.error("Gagal memutus koneksi Strava.");
        return;
      }
      toast.success("Koneksi Strava berhasil diputuskan.");
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerateWatchToken = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setCopiedToken(false);
    try {
      const res = await fetch("/api/integrations/watch-token", {
        method: "POST",
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        toast.error(data.error ?? "Gagal membuat token sinkronisasi.");
        return;
      }
      setFreshWatchToken(data.token);
      toast.success("Token sinkronisasi jam dibuat.");
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevokeWatchToken = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await fetch("/api/integrations/watch-token", { method: "DELETE" });
      setFreshWatchToken(null);
      toast.success("Token sinkronisasi jam dicabut.");
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyToken = async () => {
    if (!freshWatchToken) return;
    try {
      await navigator.clipboard.writeText(freshWatchToken);
      setCopiedToken(true);
      toast.success("Token disalin ke clipboard.");
    } catch {
      toast.error("Gagal menyalin otomatis. Salin manual dari kotak token.");
    }
  };

  const handleIntervalsConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    if (intervalsApiKey.trim().length < 6) {
      toast.error("Masukkan kode akses Intervals.icu minimal 6 karakter.");
      return;
    }
    setIsBusy(true);
    try {
      const res = await fetch("/api/integrations/intervals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: intervalsApiKey.trim(),
          athleteId: intervalsAthleteId.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        totalFetchedFromIntervals?: number;
        importedCount?: number;
        matchedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menghubungkan Intervals.icu.");
        return;
      }
      setIntervalsApiKey("");
      if ((data.importedCount ?? 0) === 0) {
        toast.info(
          "Terhubung ke Intervals.icu, namun belum ada aktivitas lari ditemukan. Klik DOWNLOAD OLD DATA di kotak Garmin pada intervals.icu, lalu tekan Sinkronkan Sekarang.",
        );
      } else {
        toast.success(
          `Intervals.icu terhubung! ${data.importedCount ?? 0} aktivitas (${data.matchedCount ?? 0} cocok).`,
        );
      }
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleIntervalsSync = async (mode: "recent" | "full" = "recent") => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const endpoint =
        mode === "full"
          ? "/api/integrations/intervals?mode=full"
          : "/api/integrations/intervals";
      const res = await fetch(endpoint, {
        method: "PUT",
      });
      const data = (await res.json()) as {
        totalFetchedFromIntervals?: number;
        importedCount?: number;
        newlyImportedCount?: number;
        matchedCount?: number;
        stravaRestrictedCount?: number;
        syncDaysBack?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal sinkronisasi Intervals.icu.");
        return;
      }

      const newlyImported = data.newlyImportedCount ?? 0;
      const stravaRestricted = data.stravaRestrictedCount ?? 0;
      const syncDays = data.syncDaysBack ?? (mode === "full" ? 1095 : 30);

      if (newlyImported > 0) {
        const extra =
          stravaRestricted > 0
            ? ` (${stravaRestricted} lari asal Strava dikunci API Strava)`
            : "";
        toast.success(
          `${newlyImported} aktivitas baru masuk dari Intervals.icu (${data.matchedCount ?? 0} cocok jadwal)${extra}.`,
        );
      } else if (stravaRestricted > 0) {
        toast.info(
          `Tidak ada aktivitas Garmin baru di ${syncDays} hari terakhir. Ditemukan ${stravaRestricted} lari di Intervals.icu yang berasal dari Strava sehingga dikunci API Strava — sambungkan Garmin Connect langsung di Connections Intervals.icu atau unggah file .fit.`,
        );
      } else if ((data.importedCount ?? 0) === 0) {
        toast.info(
          `Belum ada aktivitas lari baru di Intervals.icu (${syncDays} hari terakhir). Pastikan Garmin Connect sudah sinkron dengan jam dan terhubung di intervals.icu > Connections.`,
        );
      } else {
        toast.success(
          `Data sudah paling baru (${data.importedCount ?? 0} lari di ${syncDays} hari terakhir sudah tersinkron). Jika lari baru selesai, sinkronkan dulu jam Garmin ke app Garmin Connect di HP.`,
        );
      }
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleIntervalsDisconnect = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const res = await fetch("/api/integrations/intervals", {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Gagal memutus Intervals.icu.");
        return;
      }
      toast.success("Koneksi Intervals.icu diputuskan.");
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster />

      {/* 1. Primary Smartwatch File Import (.fit / .gpx / .tcx) */}
      <HeroSpotlight
        aria-label="Impor aktivitas jam tangan"
        className="space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickerChip variant="volt" className="gap-1.5">
            <Watch className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.importCard.badge}
          </StickerChip>
        </div>

        <div>
          <h2 className="font-display text-lg font-bold text-foreground">
            {copy.importCard.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {copy.importCard.subtitle}
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={() => setImportOpen(true)}
          className="min-h-[44px] w-full gap-2 sm:w-auto"
        >
          <FileUp className="h-4 w-4" aria-hidden="true" />
          <span>{copy.importCard.cta}</span>
        </Button>
      </HeroSpotlight>

      {/* 1B. Automatic Watch Sync via Intervals.icu (Garmin / COROS / Suunto - Free) */}
      <section className="space-y-3.5 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickerChip variant="easy" className="gap-1.5">
            <Watch className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.intervals.badge}
          </StickerChip>
          {overview.intervalsConnected ? (
            <StickerChip variant="success" size="sm">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {copy.intervals.connectedStatus()}
            </StickerChip>
          ) : null}
        </div>

        <div>
          <h2 className="font-display text-base font-bold text-foreground">
            {copy.intervals.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {copy.intervals.subtitle}
          </p>
        </div>

        {overview.intervalsConnected ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={() => void handleIntervalsSync("recent")}
              className="gap-1.5"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copy.intervals.syncNowBtn}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={isBusy}
              onClick={() => void handleIntervalsSync("full")}
              className="gap-1.5 border border-border"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{copy.intervals.fullBackfillBtn}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={isBusy}
              onClick={handleIntervalsDisconnect}
              className="gap-1.5 border border-border text-danger"
            >
              <Unlink className="h-4 w-4" aria-hidden="true" />
              <span>{copy.intervals.disconnectBtn}</span>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleIntervalsConnect} className="space-y-3">
            <CalloutNote tone="neutral" className="text-[11px]">
              {copy.intervals.guideHint}
            </CalloutNote>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Input
                type="password"
                label={copy.intervals.apiKeyLabel}
                placeholder="Tempel kode akses Intervals.icu"
                value={intervalsApiKey}
                onChange={(e) => setIntervalsApiKey(e.target.value)}
                autoComplete="off"
              />
              <Input
                type="text"
                label={copy.intervals.athleteIdLabel}
                placeholder="Contoh: i12345 (kosongkan = 0)"
                value={intervalsAthleteId}
                onChange={(e) => setIntervalsAthleteId(e.target.value)}
                autoComplete="off"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={isBusy}
              className="w-full gap-2 sm:w-auto"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copy.intervals.connectBtn}</span>
            </Button>
          </form>
        )}
      </section>

      {/* 2. Personal Auto-Sync Token (Shortcuts / Watch Bridge) */}
      <details
        open={Boolean(freshWatchToken)}
        className="group border-t border-border pt-4"
      >
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/60 px-3.5 py-2.5 text-sm font-bold text-foreground transition-colors select-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <span>Pengaturan lanjutan: sinkron Apple Watch &amp; Shortcut</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-3.5 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StickerChip variant="steady" className="gap-1.5">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {copy.watchAutoSync.badge}
            </StickerChip>
            <span
              className={`font-mono text-[11px] font-semibold ${
                overview.watchTokenConfigured
                  ? "text-zone-easy-strong dark:text-zone-easy"
                  : "text-muted"
              }`}
            >
              {overview.watchTokenConfigured
                ? copy.watchAutoSync.activeStatus
                : copy.watchAutoSync.inactiveStatus}
            </span>
          </div>

          <div>
            <h2 className="font-display text-base font-bold text-foreground">
              {copy.watchAutoSync.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {copy.watchAutoSync.subtitle}
            </p>
          </div>

          {freshWatchToken ? (
            <div className="space-y-2 rounded-xl border border-accent/40 bg-surface-2 p-3 text-xs">
              <p className="font-semibold text-foreground">
                {copy.watchAutoSync.tokenNotice}
              </p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-surface px-2.5 py-2 font-mono text-xs text-foreground">
                  {freshWatchToken}
                </code>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyToken}
                  className="shrink-0 gap-1"
                >
                  {copiedToken ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedToken ? "Disalin" : "Salin"}</span>
                </Button>
              </div>
              <p className="font-mono text-[11px] text-muted">
                {copy.watchAutoSync.endpointLabel}: POST /api/activities/ingest
                (Header Authorization: Bearer &lt;token&gt;)
              </p>
            </div>
          ) : null}

          <details className="border-t border-border pt-1 text-xs text-muted">
            <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-foreground select-none">
              {copy.watchAutoSync.iphoneGuideSummary}
            </summary>
            <ol className="mt-1 mb-2 list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed">
              <li>
                <strong className="text-foreground">Untuk jam Garmin:</strong>{" "}
                kamu tidak perlu token ini — cukup pakai kartu{" "}
                <strong className="text-foreground">Intervals.icu</strong> di
                atas yang otomatis mengambil data langsung dari Garmin Connect.
              </li>
              <li>
                <strong className="text-foreground">
                  Untuk Apple Watch di iPhone (HealthFit):
                </strong>{" "}
                buka HealthFit &gt; Export / Auto-Upload &gt; tambah Custom Web
                API dengan metode <code className="font-mono">POST</code> ke{" "}
                <code className="font-mono">
                  https://cadenza-run.vercel.app/api/activities/ingest
                </code>{" "}
                dan header{" "}
                <code className="font-mono">
                  Authorization: Bearer &lt;token&gt;
                </code>
                .
              </li>
              <li>
                <strong className="text-foreground">
                  Via iPhone Shortcuts (file .FIT/.GPX + Anti-Replay):
                </strong>{" "}
                buat Shortcut menerima file dari menu Bagikan lalu jalankan{" "}
                <em>Get Contents of URL</em> (POST Form dengan field{" "}
                <code className="font-mono">file</code>), sertakan header{" "}
                <code className="font-mono">
                  Authorization: Bearer &lt;token&gt;
                </code>
                , serta header opsional anti-replay{" "}
                <code className="font-mono">x-cadenza-timestamp</code> (UNIX
                detik) dan <code className="font-mono">x-cadenza-nonce</code>{" "}
                (UUID unik minimal 12 karakter).
              </li>
            </ol>
          </details>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={handleGenerateWatchToken}
              className="gap-1.5"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>
                {overview.watchTokenConfigured
                  ? copy.watchAutoSync.rotateBtn
                  : copy.watchAutoSync.generateBtn}
              </span>
            </Button>
            {overview.watchTokenConfigured ? (
              <Button
                type="button"
                variant="ghost"
                disabled={isBusy}
                onClick={handleRevokeWatchToken}
                className="gap-1.5 border border-border text-danger"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{copy.watchAutoSync.revokeBtn}</span>
              </Button>
            ) : null}
          </div>
        </div>
      </details>

      {/* 3. Fitbit Web API & Smartwatch Ecosystem Status (FR-66) */}
      <section className="space-y-4 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickerChip variant="steady" className="gap-1.5">
            <Watch className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.fitbit.badge}
          </StickerChip>
          {overview.fitbitConnected ? (
            <StickerChip variant="success" size="sm">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {copy.fitbit.connectedStatus()}
            </StickerChip>
          ) : null}
        </div>

        <div>
          <h2 className="font-display text-base font-bold text-foreground">
            {copy.fitbit.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {copy.fitbit.subtitle}
          </p>
        </div>

        {!fitbitServerConfigured && !overview.fitbitConnected ? (
          <CalloutNote
            tone="neutral"
            className="flex items-start gap-2 text-xs text-muted"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>{copy.fitbit.notConfiguredNotice}</span>
          </CalloutNote>
        ) : null}

        {overview.fitbitLastError ? (
          <CalloutNote tone="warning" className="text-xs text-foreground">
            Catatan sinkron Fitbit terakhir: {overview.fitbitLastError}
          </CalloutNote>
        ) : null}

        {overview.fitbitConnected ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={() => void handleFitbitSync()}
              className="min-h-[44px] gap-1.5"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copy.fitbit.syncNowBtn}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={isBusy}
              onClick={() => void handleFitbitDisconnect()}
              className="min-h-[44px] gap-1.5 border border-border text-danger"
            >
              <Unlink className="h-4 w-4" aria-hidden="true" />
              <span>{copy.fitbit.disconnectBtn}</span>
            </Button>
          </div>
        ) : fitbitServerConfigured ? (
          <a href="/api/integrations/fitbit/connect" className="inline-block">
            <Button
              type="button"
              variant="primary"
              className="min-h-[44px] gap-2"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>{copy.fitbit.connectBtn}</span>
            </Button>
          </a>
        ) : null}

        <div className="space-y-2 border-t border-border pt-4">
          <p className="text-xs font-bold text-foreground">
            Matriks Kelayakan Ekosistem Smartwatch
          </p>
          <ul className="divide-y divide-border border-y border-border">
            {ecosystemProviders.map((prov) => (
              <li
                key={prov.key}
                className="flex flex-col gap-1.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-foreground">
                      {prov.name}
                    </span>
                    <span className="text-[11px] text-muted">
                      · {prov.pathwayLabel}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted">
                    {prov.notes}
                  </p>
                  <p className="font-mono text-[10px] text-muted">
                    Izin: {prov.requestedScopeLabel}
                    {prov.lastSyncedAt
                      ? ` · Terakhir sinkron: ${formatIsoDateShortId(prov.lastSyncedAt.slice(0, 10))}`
                      : ""}
                  </p>
                </div>
                <StickerChip
                  variant={
                    prov.connected
                      ? "easy"
                      : prov.availability === "available"
                        ? "volt"
                        : "outline"
                  }
                  size="sm"
                  className="self-start sm:self-center"
                >
                  {prov.connected
                    ? "Aktif"
                    : prov.availability === "available"
                      ? "Tersedia"
                      : prov.availability === "gated"
                        ? "Terkunci Flag Server"
                        : "Menunggu API Resmi"}
                </StickerChip>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. Strava OAuth & Webhook */}
      <section className="space-y-3.5 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickerChip variant="tempo" className="gap-1.5">
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.strava.badge}
          </StickerChip>
          {overview.stravaConnected ? (
            <StickerChip variant="success" size="sm">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {copy.strava.connectedStatus()}
            </StickerChip>
          ) : null}
        </div>

        <div>
          <h2 className="font-display text-base font-bold text-foreground">
            {copy.strava.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {copy.strava.subtitle}
          </p>
        </div>

        <CalloutNote
          tone="neutral"
          className="flex items-start gap-2 text-[11px]"
        >
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
            aria-hidden="true"
          />
          <span>{copy.strava.complianceNote}</span>
        </CalloutNote>

        {!stravaServerConfigured && !overview.stravaConnected ? (
          <CalloutNote
            tone="warning"
            className="flex items-start gap-2 text-foreground"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-warning-strong dark:text-warning"
              aria-hidden="true"
            />
            <span>{copy.strava.notConfiguredNotice}</span>
          </CalloutNote>
        ) : null}

        {overview.stravaConnected ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={handleStravaSync}
              className="gap-1.5"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copy.strava.syncNowBtn}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={isBusy}
              onClick={handleStravaDisconnect}
              className="gap-1.5 border border-border text-danger"
            >
              <Unlink className="h-4 w-4" aria-hidden="true" />
              <span>{copy.strava.disconnectBtn}</span>
            </Button>
          </div>
        ) : stravaServerConfigured ? (
          <a href="/api/integrations/strava/connect" className="inline-block">
            <Button type="button" variant="primary" className="gap-2">
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>{copy.strava.connectBtn}</span>
            </Button>
          </a>
        ) : null}
      </section>

      {/* 4. Recent Synced Smartwatch Activities */}
      <section className="space-y-3 border-t border-border pt-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-foreground">
            {copy.recentActivities.title}
          </h2>
          <Activity className="h-4 w-4 text-muted" aria-hidden="true" />
        </div>

        {overview.recentActivities.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted">
            {copy.recentActivities.empty}
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {overview.recentActivities.map((act) => (
              <li
                key={act.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-foreground">
                      {copy.providerLabels[act.provider] ?? act.provider}
                    </span>
                    <span className="font-mono text-muted">
                      {formatIsoDateShortId(
                        formatTimestampDateInTimezone(act.startedAt, timezone),
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono text-[11px] text-muted tabular-nums">
                    <span className="font-semibold text-foreground">
                      {formatMetersAsKmId(act.distanceM)}
                    </span>
                    <span>{formatDurationMinutesId(act.movingTimeS)}</span>
                    {act.avgHr ? <span>Heart Rate {act.avgHr} bpm</span> : null}
                    {act.trimp !== null ? <span>Beban {act.trimp}</span> : null}
                  </div>
                </div>

                {act.matchedSessionId ? (
                  <Link
                    href={`/plan/${act.matchedSessionId}`}
                    className="inline-flex min-h-[44px] items-center rounded-lg bg-zone-easy px-3 py-1 font-mono text-[11px] font-bold text-ink hover:opacity-90 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                  >
                    Lihat Sesi
                  </Link>
                ) : (
                  <span className="font-mono text-[11px] text-muted">
                    Tidak terikat sesi
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ActivityImportSheet open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
