"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coffee,
  Minus,
  MinusCircle,
  PauseCircle,
  PlusCircle,
  Table2,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { formatIsoDateShortId } from "@/lib/i18n/training-ui";
import { formatPaceSecPerKmId, formatTimeHmsId } from "@/lib/training/progress";
import type { FullProgressBundle } from "@/services/progress.service";
import { DurationInputs } from "@/components/onboarding/onboarding-fields";
import { ProgressSubnav } from "@/components/progress/progress-subnav";
import { ProgressRing } from "@/components/training/progress-ring";
import { Button } from "@/components/ui/button";
import { ChoicePill } from "@/components/ui/choice-pill";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Toaster, toast } from "@/components/ui/toast";

interface ProgressDashboardProps {
  progress: FullProgressBundle;
}

/**
 * Progress analytics overview (/progress) structured around the
 * Fajar Telemetri editorial hierarchy: one Hero Verdict card above calm,
 * hairline-divided telemetry sections.
 */
export function ProgressDashboard({ progress }: ProgressDashboardProps) {
  const router = useRouter();
  const [windowWeeks, setWindowWeeks] = React.useState<"all" | "4" | "8">(
    "all",
  );
  const [showVolumeTable, setShowVolumeTable] = React.useState(false);
  const [showTrendTable, setShowTrendTable] = React.useState(false);
  const [showBanisterTable, setShowBanisterTable] = React.useState(false);
  const [showConsistencyTable, setShowConsistencyTable] = React.useState(false);
  const [showHrZonesTable, setShowHrZonesTable] = React.useState(false);
  const [showPredictionTable, setShowPredictionTable] = React.useState(false);
  const [selectedVolumeIdx, setSelectedVolumeIdx] = React.useState<
    number | null
  >(null);
  const [selectedTrendIdx, setSelectedTrendIdx] = React.useState<number | null>(
    null,
  );

  // FR-40 Race Result Updater Sheet
  const [raceOpen, setRaceOpen] = React.useState(false);
  const [raceName, setRaceName] = React.useState("");
  const [raceDistanceM, setRaceDistanceM] = React.useState<number>(10_000);
  const [raceSeconds, setRaceSeconds] = React.useState<number>(3_600);
  const [savingRace, setSavingRace] = React.useState(false);

  const handleSaveRaceResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRace) return;
    setSavingRace(true);
    try {
      const res = await fetch("/api/progress/race-result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          distanceM: raceDistanceM,
          timeS: Math.max(360, raceSeconds),
          raceName: raceName.trim() || null,
          surface: "road",
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Gagal menyimpan hasil lomba.");
        return;
      }
      setRaceOpen(false);
      setRaceName("");
      toast.success(data.message ?? "Prediksi lomba berhasil diperbarui.");
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat menyimpan hasil lomba.");
    } finally {
      setSavingRace(false);
    }
  };

  const visibleVolume = React.useMemo(() => {
    if (windowWeeks === "4") return progress.weeklyVolume.slice(-4);
    if (windowWeeks === "8") return progress.weeklyVolume.slice(-8);
    return progress.weeklyVolume;
  }, [progress.weeklyVolume, windowWeeks]);

  const maxVolumeKm = Math.max(
    10,
    ...visibleVolume.map((w) => Math.max(w.plannedKm, w.actualKm)),
  );
  const volumeTicks = [Math.round(maxVolumeKm), Math.round(maxVolumeKm / 2), 0];
  const activeVolumePoint =
    selectedVolumeIdx !== null && visibleVolume[selectedVolumeIdx]
      ? visibleVolume[selectedVolumeIdx]
      : (visibleVolume[visibleVolume.length - 1] ?? null);

  // SVG polyline coordinates for easy pace & heart rate trend
  const trendPoints = progress.easyTrend;
  const paces = trendPoints.map((p) => p.paceSecPerKm);
  const minPace = paces.length > 0 ? Math.min(...paces) - 10 : 300;
  const maxPace = paces.length > 0 ? Math.max(...paces) + 10 : 420;
  const paceSpan = Math.max(20, maxPace - minPace);

  const hrValues = trendPoints
    .map((p) => p.avgHr)
    .filter((v): v is number => v !== null);
  const minHr = hrValues.length > 0 ? Math.min(...hrValues) - 8 : 120;
  const maxHr = hrValues.length > 0 ? Math.max(...hrValues) + 8 : 175;
  const hrSpan = Math.max(15, maxHr - minHr);
  const activeTrendPoint =
    selectedTrendIdx !== null && trendPoints[selectedTrendIdx]
      ? trendPoints[selectedTrendIdx]
      : (trendPoints[trendPoints.length - 1] ?? null);

  const verdictChipVariant =
    progress.overallVerdict.status === "improving"
      ? "easy"
      : progress.overallVerdict.status === "recovering"
        ? "steady"
        : progress.overallVerdict.status === "steady"
          ? "volt"
          : "default";

  const easyVerdictChipVariant =
    progress.easyTrendVerdict === "improving"
      ? "easy"
      : progress.easyTrendVerdict === "declining"
        ? "steady"
        : progress.easyTrendVerdict === "steady"
          ? "volt"
          : "default";

  const totalHrZonePct = progress.hrZoneDistribution.reduce(
    (sum, z) => sum + z.pct,
    0,
  );

  return (
    <div className="space-y-8">
      <Toaster />

      {/* Sub-navigation: Ringkasan Latihan <-> Rekap Lomba */}
      <ProgressSubnav
        active="overview"
        raceCount={progress.raceReports.length}
      />

      {/* Hero Verdict: single radial-accent editorial surface establishing visual hierarchy */}
      <HeroSpotlight
        aria-label="Ringkasan progres"
        padding="spacious"
        className="space-y-6"
      >
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-center">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <StickerChip variant={verdictChipVariant}>
                {progress.overallVerdict.badgeLabel}
              </StickerChip>
              <span className="text-xs font-medium text-muted">
                Evaluasi 4 minggu terakhir
              </span>
            </div>

            <h2 className="max-w-[18ch] font-display text-3xl leading-[1.08] font-extrabold tracking-tight text-foreground sm:text-4xl">
              {progress.overallVerdict.headline}
            </h2>

            <p className="max-w-[52ch] text-sm leading-relaxed text-muted">
              {progress.overallVerdict.explanation}
            </p>

            <div className="pt-1">
              <Link href="/progress/races" className="inline-block">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-[44px] gap-1.5"
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Rekap Lomba</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          </div>

          <dl className="divide-y divide-border tabular-nums lg:border-l lg:border-border lg:pl-8">
            <div className="flex items-center gap-4 pb-4">
              <ProgressRing
                size={76}
                strokeWidth={7}
                valuePct={progress.consistencyPctOverall}
                label={
                  progress.hasActivePlan
                    ? "Kepatuhan jadwal"
                    : "Konsistensi mingguan"
                }
                centerTop={`${progress.consistencyPctOverall}%`}
                centerBottom={progress.hasActivePlan ? "Patuh" : "Aktif"}
              />
              <div className="min-w-0">
                <dd className="sr-only">{progress.consistencyPctOverall}%</dd>
                <dt className="text-sm font-bold text-foreground">
                  {progress.hasActivePlan ? "Kepatuhan jadwal" : "Minggu aktif"}
                </dt>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {progress.hasActivePlan
                    ? "Persentase sesi rencana yang terpenuhi"
                    : "Rasio minggu aktif dari riwayatmu"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 pt-4">
              <div>
                <dt className="text-xs font-medium text-muted">Total Lari</dt>
                <dd className="mt-1 font-display text-2xl leading-none font-extrabold whitespace-nowrap text-foreground sm:text-3xl">
                  {progress.totalActivitiesSynced.toLocaleString("id-ID")}
                  <span className="ml-1 text-sm font-semibold text-muted">
                    kali
                  </span>
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-muted">Total Jarak</dt>
                <dd className="mt-1 font-display text-2xl leading-none font-extrabold whitespace-nowrap text-foreground sm:text-3xl">
                  {progress.totalRunKm.toLocaleString("id-ID", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                  <span className="ml-1 text-sm font-semibold text-muted">
                    km
                  </span>
                </dd>
              </div>
            </div>
          </dl>
        </div>

        {/* 4 verdict signals separated cleanly by hairline */}
        <ul className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-6 lg:grid-cols-4">
          {progress.overallVerdict.signals.map((sig) => {
            const IconComp =
              sig.direction === "up"
                ? TrendingUp
                : sig.direction === "down"
                  ? TrendingDown
                  : Minus;
            const iconTone =
              sig.tone === "positive"
                ? "text-zone-easy-strong dark:text-zone-easy"
                : sig.tone === "warning"
                  ? "text-warning-strong dark:text-warning"
                  : "text-muted";
            return (
              <li
                key={sig.id}
                className="flex flex-col justify-between gap-1.5"
              >
                <div className="flex min-h-[2rem] items-start gap-1.5 sm:min-h-0 sm:items-center">
                  <span className="text-xs leading-4 font-medium text-muted">
                    {sig.label}
                  </span>
                  <IconComp
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 sm:mt-0 ${iconTone}`}
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-0.5">
                  <p className="text-lg font-bold text-foreground tabular-nums">
                    {sig.value}
                  </p>
                  <p className="text-[11px] leading-snug text-muted tabular-nums">
                    {sig.deltaText}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </HeroSpotlight>

      {/* FR-17b Planless Watch Analytics CTA */}
      {!progress.hasActivePlan ? (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface-2/60 p-4 sm:flex-row sm:items-center sm:px-5">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-bold text-foreground">
                {progress.totalActivitiesSynced} catatan lari dari jam tangan
                sudah dirangkum
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Semua aktivitasmu sudah dianalisis di bawah ini. Jika ingin
                jadwal latihan terstruktur menuju target jarak atau lomba, buat
                rencana kapan saja.
              </p>
            </div>
          </div>
          <Link href="/onboarding" className="shrink-0">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="min-h-[44px] gap-1.5"
            >
              <span>Buat Rencana Lari</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      ) : null}

      {/* Time window toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
        <div>
          <p className="text-sm font-semibold text-foreground">
            Rentang waktu analisis
          </p>
          <p className="text-xs text-muted">
            Saring grafik jarak mingguan dan tabel kepatuhan.
          </p>
        </div>
        <CustomDropdown
          size="sm"
          align="right"
          ariaLabel="Pilih rentang minggu analisis"
          className="w-full max-w-[260px]"
          value={windowWeeks}
          onChange={(val) => setWindowWeeks(val as "all" | "4" | "8")}
          options={[
            { value: "all", label: "Semua Minggu (maksimal 12)" },
            { value: "8", label: "8 Minggu Terakhir" },
            { value: "4", label: "4 Minggu Terakhir" },
          ]}
        />
      </div>

      {/* Primary Telemetry Grid: Volume & Efficiency */}
      <div className="grid grid-cols-1 gap-8 border-t border-border pt-7 lg:grid-cols-2 lg:gap-10">
        {/* Section 1: Weekly Volume (Dual-bar editorial layout) */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                {progress.hasActivePlan
                  ? "Jarak lari mingguan"
                  : "Jarak lari 8 minggu terakhir"}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {progress.hasActivePlan
                  ? "Batang tipis menandai target jadwal, batang penuh menandai jarak tercatat."
                  : "Akumulasi kilometer setiap minggu dari Senin hingga Minggu."}
              </p>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowVolumeTable((prev) => !prev)}
              className="min-h-[44px] shrink-0 gap-1.5 border border-border"
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showVolumeTable ? "Sembunyikan tabel" : "Lihat tabel"}
              </span>
            </Button>
          </div>

          {visibleVolume.length > 0 ? (
            <div className="space-y-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 360 158"
                role="img"
                aria-label="Grafik perbandingan volume lari mingguan rencana dan aktual"
                className="h-44 w-full overflow-visible"
              >
                <title>Volume Mingguan Rencana vs Aktual</title>
                {volumeTicks.map((tick, tIdx) => {
                  const yPos = 24 + (tIdx / 2) * 98;
                  return (
                    <g key={tIdx}>
                      <line
                        x1="34"
                        y1={yPos}
                        x2="352"
                        y2={yPos}
                        className={
                          tIdx === 2
                            ? "stroke-border-strong/50"
                            : "stroke-border"
                        }
                        strokeWidth={tIdx === 2 ? "1.25" : "1"}
                        strokeDasharray={tIdx === 2 ? undefined : "3 3"}
                      />
                      <text
                        x="28"
                        y={yPos + 3}
                        textAnchor="end"
                        className="fill-muted text-[9px] tabular-nums"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}
                {visibleVolume.map((w, idx) => {
                  const plotX = 38;
                  const plotW = 312;
                  const slotW = plotW / Math.max(1, visibleVolume.length);
                  const hasPlanned = progress.hasActivePlan && w.plannedKm > 0;
                  const fullBarW = Math.min(26, Math.max(12, slotW * 0.56));
                  const thinBarW = Math.max(6, Math.round(fullBarW * 0.36));
                  const groupCenter = plotX + idx * slotW + slotW * 0.5;
                  const planH = Math.round((w.plannedKm / maxVolumeKm) * 98);
                  const actualH = Math.round((w.actualKm / maxVolumeKm) * 98);
                  const actualTopY = 122 - actualH;
                  const isSelected =
                    selectedVolumeIdx === null
                      ? idx === visibleVolume.length - 1
                      : selectedVolumeIdx === idx;
                  const axisLabel = w.label ?? `M${w.weekIndex}`;

                  return (
                    <g
                      key={`${w.weekIndex}-${axisLabel}`}
                      onClick={() => setSelectedVolumeIdx(idx)}
                      className="cursor-pointer"
                    >
                      {hasPlanned ? (
                        <>
                          <rect
                            x={groupCenter - fullBarW * 0.55}
                            y={122 - planH}
                            width={thinBarW}
                            height={Math.max(2, planH)}
                            rx="3"
                            className="fill-surface-3 stroke-border-strong/40"
                            strokeWidth="1"
                          />
                          <rect
                            x={groupCenter - fullBarW * 0.55 + thinBarW + 3}
                            y={actualTopY}
                            width={Math.max(10, fullBarW - thinBarW - 2)}
                            height={Math.max(2, actualH)}
                            rx="4"
                            className={
                              isSelected ? "fill-accent" : "fill-accent/70"
                            }
                          />
                        </>
                      ) : (
                        <rect
                          x={groupCenter - fullBarW / 2}
                          y={actualTopY}
                          width={fullBarW}
                          height={Math.max(2, actualH)}
                          rx="4"
                          className={
                            w.isHistorical
                              ? isSelected
                                ? "fill-secondary"
                                : "fill-secondary/65"
                              : isSelected
                                ? "fill-accent"
                                : "fill-accent/70"
                          }
                        />
                      )}
                      {w.actualKm > 0 ? (
                        <text
                          x={groupCenter}
                          y={Math.max(12, actualTopY - 4)}
                          textAnchor="middle"
                          className="fill-foreground text-[8.5px] font-bold tabular-nums"
                        >
                          {w.actualKm.toFixed(0)}
                        </text>
                      ) : null}
                      <text
                        x={groupCenter}
                        y="140"
                        textAnchor="middle"
                        className="fill-muted text-[8.5px]"
                      >
                        {axisLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {activeVolumePoint ? (
                <p className="border-l-2 border-accent pl-3 text-xs text-foreground tabular-nums">
                  <strong>
                    {activeVolumePoint.label ??
                      `Minggu ${activeVolumePoint.weekIndex}`}
                  </strong>
                  : {activeVolumePoint.actualKm.toFixed(1).replace(".", ",")} km
                  tercatat
                  {activeVolumePoint.plannedKm > 0
                    ? ` dari target ${activeVolumePoint.plannedKm.toFixed(1).replace(".", ",")} km (${activeVolumePoint.adherencePct}%)`
                    : activeVolumePoint.isHistorical
                      ? " (riwayat sebelum rencana)"
                      : ""}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                {progress.hasActivePlan ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2 rounded-xs border border-border-strong/40 bg-surface-3" />
                    Target jadwal
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-3 rounded-xs bg-accent" />
                  Jarak tercatat
                </span>
                {visibleVolume.some((v) => v.isHistorical) ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-3 rounded-xs bg-secondary" />
                    Riwayat sebelum rencana
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          <p className="text-sm leading-relaxed text-muted">
            {progress.volumeSummary}
          </p>

          {showVolumeTable && visibleVolume.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Minggu</th>
                    {progress.hasActivePlan ? (
                      <>
                        <th className="px-3 py-2 font-semibold">Tahap</th>
                        <th className="px-3 py-2 font-semibold">Target</th>
                      </>
                    ) : null}
                    <th className="px-3 py-2 font-semibold">Jarak Lari</th>
                    {progress.hasActivePlan ? (
                      <th className="px-3 py-2 font-semibold">Terpenuhi</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleVolume.map((w) => (
                    <tr key={w.weekIndex}>
                      <td className="px-3 py-2 font-semibold">
                        Minggu {w.weekIndex}
                      </td>
                      {progress.hasActivePlan ? (
                        <>
                          <td className="px-3 py-2">{w.phase}</td>
                          <td className="px-3 py-2 tabular-nums">
                            {w.plannedKm.toFixed(1)} km
                          </td>
                        </>
                      ) : null}
                      <td className="px-3 py-2 tabular-nums">
                        {w.actualKm.toFixed(1)} km
                      </td>
                      {progress.hasActivePlan ? (
                        <td className="px-3 py-2 tabular-nums">
                          {w.adherencePct}%
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        {/* Section 2: Easy Pace & Heart Rate Efficiency Trend */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-foreground">
                  Pace &amp; Heart Rate Lari Santai
                </h2>
                <StickerChip variant={easyVerdictChipVariant} size="sm">
                  {progress.easyTrendVerdictLabel}
                </StickerChip>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Jika garis pace naik saat garis detak jantung turun, kebugaran
                aerobikmu meningkat.
              </p>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowTrendTable((prev) => !prev)}
              className="min-h-[44px] shrink-0 gap-1.5 border border-border"
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showTrendTable ? "Sembunyikan tabel" : "Lihat tabel"}
              </span>
            </Button>
          </div>

          {trendPoints.length > 0 ? (
            <div className="space-y-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 360 152"
                role="img"
                aria-label="Grafik tren kecepatan lari santai dan rata-rata detak jantung"
                className="h-44 w-full overflow-visible"
              >
                <title>Tren Pace Lari Santai dan Heart Rate</title>
                {[20, 62, 104].map((yPos, rIdx) => (
                  <line
                    key={yPos}
                    x1="44"
                    y1={yPos}
                    x2="316"
                    y2={yPos}
                    className={
                      rIdx === 2 ? "stroke-border-strong/50" : "stroke-border"
                    }
                    strokeWidth="1"
                    strokeDasharray={rIdx === 2 ? undefined : "3 3"}
                  />
                ))}
                <text
                  x="40"
                  y="24"
                  textAnchor="end"
                  className="fill-accent text-[8.5px] font-semibold tabular-nums"
                >
                  {formatPaceSecPerKmId(Math.round(minPace)).replace("/km", "")}
                </text>
                <text
                  x="40"
                  y="108"
                  textAnchor="end"
                  className="fill-muted text-[8.5px] tabular-nums"
                >
                  {formatPaceSecPerKmId(Math.round(maxPace)).replace("/km", "")}
                </text>
                {hrValues.length > 0 ? (
                  <>
                    <text
                      x="320"
                      y="24"
                      textAnchor="start"
                      className="fill-secondary text-[8.5px] font-semibold tabular-nums"
                    >
                      {Math.round(maxHr)}
                    </text>
                    <text
                      x="320"
                      y="108"
                      textAnchor="start"
                      className="fill-muted text-[8.5px] tabular-nums"
                    >
                      {Math.round(minHr)}
                    </text>
                  </>
                ) : null}

                {trendPoints.length >= 2 ? (
                  <polyline
                    fill="none"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="stroke-accent"
                    points={trendPoints
                      .map((p, idx) => {
                        const x =
                          48 +
                          (idx / Math.max(1, trendPoints.length - 1)) * 264;
                        const norm = 1 - (p.paceSecPerKm - minPace) / paceSpan;
                        const y = 104 - norm * 84;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(" ")}
                  />
                ) : null}

                {trendPoints.filter((p) => p.avgHr !== null).length >= 2 ? (
                  <polyline
                    fill="none"
                    strokeWidth="2.5"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                    className="stroke-secondary"
                    points={trendPoints
                      .map((p, idx) => {
                        if (p.avgHr === null) return null;
                        const x =
                          48 +
                          (idx / Math.max(1, trendPoints.length - 1)) * 264;
                        const norm = (p.avgHr - minHr) / hrSpan;
                        const y = 104 - norm * 84;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .filter((pt): pt is string => pt !== null)
                      .join(" ")}
                  />
                ) : null}

                {trendPoints.map((p, idx) => {
                  const x =
                    trendPoints.length === 1
                      ? 180
                      : 48 + (idx / (trendPoints.length - 1)) * 264;
                  const norm = 1 - (p.paceSecPerKm - minPace) / paceSpan;
                  const y = 104 - norm * 84;
                  const active =
                    activeTrendPoint?.date === p.date &&
                    activeTrendPoint?.paceSecPerKm === p.paceSecPerKm;
                  return (
                    <circle
                      key={`${p.date}-${idx}`}
                      cx={x}
                      cy={y}
                      r={active ? "5.5" : "4"}
                      onClick={() => setSelectedTrendIdx(idx)}
                      className="cursor-pointer fill-accent stroke-surface"
                      strokeWidth="2"
                    />
                  );
                })}

                {trendPoints.length > 0 ? (
                  <>
                    <text
                      x="48"
                      y="134"
                      textAnchor="start"
                      className="fill-muted text-[8.5px]"
                    >
                      {formatIsoDateShortId(trendPoints[0]!.date)}
                    </text>
                    {trendPoints.length > 1 ? (
                      <text
                        x="312"
                        y="134"
                        textAnchor="end"
                        className="fill-muted text-[8.5px]"
                      >
                        {formatIsoDateShortId(
                          trendPoints[trendPoints.length - 1]!.date,
                        )}
                      </text>
                    ) : null}
                  </>
                ) : null}
              </svg>

              {activeTrendPoint ? (
                <p className="border-l-2 border-accent pl-3 text-xs text-foreground tabular-nums">
                  <strong>{formatIsoDateShortId(activeTrendPoint.date)}</strong>{" "}
                  · {activeTrendPoint.distanceKm.toFixed(1).replace(".", ",")}{" "}
                  km · {formatPaceSecPerKmId(activeTrendPoint.paceSecPerKm)}
                  {activeTrendPoint.avgHr
                    ? ` · ${activeTrendPoint.avgHr} bpm`
                    : ""}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-accent" />
                  Pace lari santai (kiri, atas = lebih cepat)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-secondary" />
                  Heart Rate (kanan, bpm)
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl bg-surface-2 p-3.5 text-xs text-muted">
              <Activity className="h-4 w-4 shrink-0 text-accent" />
              <span>
                Hubungkan jam tangan atau unggah file lari agar perkembangan
                kecepatan dan detak jantung otomatis terlihat.
              </span>
            </div>
          )}

          <p className="text-sm leading-relaxed text-muted">
            {progress.easyTrendSummary}
          </p>

          {showTrendTable && trendPoints.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Tanggal</th>
                    <th className="px-3 py-2 font-semibold">Jarak</th>
                    <th className="px-3 py-2 font-semibold">Pace</th>
                    <th className="px-3 py-2 font-semibold">Setara Datar</th>
                    <th className="px-3 py-2 font-semibold">Heart Rate</th>
                    <th className="px-3 py-2 font-semibold">Skor Tenaga</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {trendPoints.map((p, i) => (
                    <tr key={`${p.date}-${i}`}>
                      <td className="px-3 py-2">{p.date}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {p.distanceKm.toFixed(1)} km
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {formatPaceSecPerKmId(p.paceSecPerKm)}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {p.gapSecPerKm
                          ? formatPaceSecPerKmId(p.gapSecPerKm)
                          : "—"}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {p.avgHr ? `${p.avgHr} bpm` : "—"}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {p.efficiencyFactor ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </div>

      {/* Body Readiness & Schedule Adherence */}
      <div className="grid grid-cols-1 gap-8 border-t border-border pt-7 lg:grid-cols-2 lg:gap-10">
        {/* Section 3: Banister Fitness / Fatigue / Form */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-foreground">
                  Kondisi tubuh &amp; kesiapan
                </h2>
                <StickerChip
                  variant={
                    progress.banister.formState === "fresh"
                      ? "easy"
                      : progress.banister.formState === "fatigued"
                        ? "hard"
                        : "steady"
                  }
                  size="sm"
                >
                  {progress.banister.formLabel}
                </StickerChip>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Keseimbangan antara daya tahan 6 minggu dan beban 7 hari
                terakhir.
              </p>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowBanisterTable((prev) => !prev)}
              className="min-h-[44px] shrink-0 gap-1.5 border border-border"
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showBanisterTable ? "Sembunyikan tabel" : "Lihat tabel"}
              </span>
            </Button>
          </div>

          <div className="grid grid-cols-3 divide-x divide-border border-y border-border py-3">
            <div className="flex flex-col justify-between pr-3">
              <span className="block min-h-[2rem] text-xs leading-4 text-muted sm:min-h-0">
                Daya Tahan
              </span>
              <div className="mt-1">
                <span className="block text-xl font-bold text-foreground tabular-nums">
                  {progress.banister.currentCtl.toFixed(1)}
                </span>
                <span className="block text-[11px] text-muted tabular-nums">
                  {progress.overallVerdict.ctlDelta28d >= 0.5
                    ? `+${progress.overallVerdict.ctlDelta28d.toFixed(1)} vs 28 hari`
                    : progress.overallVerdict.ctlDelta28d <= -0.5
                      ? `${progress.overallVerdict.ctlDelta28d.toFixed(1)} vs 28 hari`
                      : "6 minggu"}
                </span>
              </div>
            </div>
            <div className="flex flex-col justify-between px-3">
              <span className="block min-h-[2rem] text-xs leading-4 text-muted sm:min-h-0">
                Beban Mingguan
              </span>
              <div className="mt-1">
                <span className="block text-xl font-bold text-foreground tabular-nums">
                  {progress.banister.currentAtl.toFixed(1)}
                </span>
                <span className="block text-[11px] text-muted">7 hari</span>
              </div>
            </div>
            <div className="flex flex-col justify-between pl-3">
              <span className="block min-h-[2rem] text-xs leading-4 text-muted sm:min-h-0">
                Kesiapan Tubuh
              </span>
              <div className="mt-1">
                <span className="block text-xl font-bold text-foreground tabular-nums">
                  {progress.banister.currentTsb >= 0
                    ? `+${progress.banister.currentTsb.toFixed(1)}`
                    : progress.banister.currentTsb.toFixed(1)}
                </span>
                <span className="block text-[11px] text-muted">
                  {progress.banister.formLabel}
                </span>
              </div>
            </div>
          </div>

          {progress.banister.series.length >= 2 ? (
            <div className="space-y-3">
              {(() => {
                const pts = progress.banister.series;
                const maxLoadVal = Math.max(
                  15,
                  ...pts.map((p) => Math.max(p.ctl, p.atl)),
                );
                const ctlPath = pts
                  .map((p, idx) => {
                    const x = 34 + (idx / Math.max(1, pts.length - 1)) * 314;
                    const y = 104 - (p.ctl / maxLoadVal) * 84;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(" ");
                const atlPath = pts
                  .map((p, idx) => {
                    const x = 34 + (idx / Math.max(1, pts.length - 1)) * 314;
                    const y = 104 - (p.atl / maxLoadVal) * 84;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(" ");
                return (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 360 132"
                    role="img"
                    aria-label="Grafik perbandingan daya tahan dan rasa lelah selama 28 hari terakhir"
                    className="h-36 w-full overflow-visible"
                  >
                    <title>Grafik Daya Tahan dan Rasa Lelah 28 Hari</title>
                    <line
                      x1="34"
                      y1="20"
                      x2="348"
                      y2="20"
                      className="stroke-border"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1="34"
                      y1="104"
                      x2="348"
                      y2="104"
                      className="stroke-border-strong/50"
                      strokeWidth="1"
                    />
                    <text
                      x="28"
                      y="24"
                      textAnchor="end"
                      className="fill-muted text-[8.5px] tabular-nums"
                    >
                      {Math.round(maxLoadVal)}
                    </text>
                    <text
                      x="28"
                      y="108"
                      textAnchor="end"
                      className="fill-muted text-[8.5px] tabular-nums"
                    >
                      0
                    </text>
                    <polyline
                      fill="none"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="stroke-secondary"
                      points={ctlPath}
                    />
                    <polyline
                      fill="none"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="stroke-warning-strong dark:stroke-warning"
                      points={atlPath}
                    />
                    <text
                      x="34"
                      y="122"
                      textAnchor="start"
                      className="fill-muted text-[8.5px]"
                    >
                      28 hari lalu
                    </text>
                    <text
                      x="348"
                      y="122"
                      textAnchor="end"
                      className="fill-muted text-[8.5px]"
                    >
                      Hari ini
                    </text>
                  </svg>
                );
              })()}
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-secondary" />
                  Daya Tahan (6 minggu terakhir)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-warning-strong dark:bg-warning" />
                  Beban Mingguan (7 hari terakhir)
                </span>
              </div>
            </div>
          ) : null}

          <p className="text-sm leading-relaxed text-muted">
            {progress.banister.summary}
          </p>

          {showBanisterTable ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Tanggal</th>
                    <th className="px-3 py-2 font-semibold">Skor Lari</th>
                    <th className="px-3 py-2 font-semibold">Daya Tahan</th>
                    <th className="px-3 py-2 font-semibold">Beban 7 Hari</th>
                    <th className="px-3 py-2 font-semibold">Kesiapan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {progress.banister.series.slice(-14).map((row) => (
                    <tr key={row.date}>
                      <td className="px-3 py-2">{row.date}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {row.dailyLoad}
                      </td>
                      <td className="px-3 py-2 tabular-nums">{row.ctl}</td>
                      <td className="px-3 py-2 tabular-nums">{row.atl}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {row.tsb >= 0 ? `+${row.tsb}` : row.tsb}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        {/* Section 4: Consistency & 12-Week Calendar Heatmap (FR-41) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                {progress.hasActivePlan
                  ? "Kepatuhan jadwal mingguan"
                  : "Kebiasaan lari 8 minggu terakhir"}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {progress.calendarHeatmap.targetStreakSummary}
              </p>
            </div>

            {progress.consistency.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowConsistencyTable((prev) => !prev)}
                className="min-h-[44px] shrink-0 gap-1.5 border border-border"
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showConsistencyTable ? "Sembunyikan tabel" : "Lihat tabel"}
                </span>
              </Button>
            ) : null}
          </div>

          {progress.calendarHeatmap.eightWeekBars.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">
                Persentase kepatuhan 8 minggu terakhir
              </p>
              <div className="flex h-24 items-end gap-2">
                {progress.calendarHeatmap.eightWeekBars.map((bar) => {
                  const barHeight = Math.max(8, Math.min(100, bar.pct));
                  const barColor =
                    bar.tier === "upcoming"
                      ? "bg-surface-3"
                      : bar.pct >= 70
                        ? "bg-zone-easy-strong dark:bg-zone-easy"
                        : bar.pct >= 50
                          ? "bg-warning-strong dark:bg-warning"
                          : "bg-danger";
                  return (
                    <div
                      key={bar.weekIndex}
                      className="flex flex-1 flex-col items-center gap-1"
                    >
                      <span className="text-[11px] text-muted tabular-nums">
                        {bar.tier === "upcoming" ? "—" : `${bar.pct}%`}
                      </span>
                      <div className="flex h-14 w-full items-end rounded-md bg-surface-2 px-1 py-0.5">
                        <div
                          style={{ height: `${barHeight}%` }}
                          className={`w-full rounded-sm ${barColor}`}
                        />
                      </div>
                      <span className="text-[10px] text-muted tabular-nums">
                        {bar.weekIndex < 0
                          ? `-${Math.abs(bar.weekIndex)}`
                          : `M${bar.weekIndex}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                Peta kalender harian 12 minggu
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2
                    className="h-3 w-3 text-zone-easy-strong dark:text-zone-easy"
                    aria-hidden="true"
                  />
                  Selesai
                </span>
                <span className="inline-flex items-center gap-1">
                  <Coffee
                    className="h-3 w-3 text-zone-mobility-strong dark:text-zone-mobility"
                    aria-hidden="true"
                  />
                  Istirahat Terencana
                </span>
                <span className="inline-flex items-center gap-1">
                  <MinusCircle
                    className="h-3 w-3 text-danger"
                    aria-hidden="true"
                  />
                  Terlewat
                </span>
                <span className="inline-flex items-center gap-1">
                  <PauseCircle
                    className="h-3 w-3 text-warning-strong dark:text-warning"
                    aria-hidden="true"
                  />
                  Jeda Sakit/Cedera
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-muted" aria-hidden="true" />
                  Belum Tiba
                </span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-[10px] font-medium text-muted">
              <span className="text-center">Sen</span>
              <span className="text-center">Sel</span>
              <span className="text-center">Rab</span>
              <span className="text-center">Kam</span>
              <span className="text-center">Jum</span>
              <span className="text-center">Sab</span>
              <span className="text-center">Min</span>
            </div>

            <div className="space-y-1">
              {progress.calendarHeatmap.weeks.map((wk, wIdx) => (
                <div
                  key={`${wk.startDate}-${wIdx}`}
                  className="grid grid-cols-7 gap-1"
                >
                  {wk.days.map((day) => {
                    const cellClass =
                      day.status === "completed"
                        ? "border-zone-easy-strong/40 bg-zone-easy/20 text-zone-easy-strong dark:text-zone-easy"
                        : day.status === "planned_rest"
                          ? "border-zone-mobility-strong/30 bg-zone-mobility/15 text-zone-mobility-strong dark:text-zone-mobility"
                          : day.status === "missed"
                            ? "border-danger/40 bg-danger/15 text-danger"
                            : day.status === "sick_pause"
                              ? "border-warning-strong/40 bg-warning/20 text-warning-strong dark:text-warning"
                              : "border-border bg-surface text-muted";

                    return (
                      <div
                        key={day.date}
                        title={`${day.date} · ${day.statusLabel}${day.sessionTitle ? ` (${day.sessionTitle})` : ""}`}
                        aria-label={`${day.date}: ${day.statusLabel}`}
                        className={`flex h-6 items-center justify-center rounded-md border ${cellClass}`}
                      >
                        {day.status === "completed" ? (
                          <CheckCircle2
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                        ) : day.status === "planned_rest" ? (
                          <Coffee className="h-3 w-3" aria-hidden="true" />
                        ) : day.status === "missed" ? (
                          <MinusCircle className="h-3 w-3" aria-hidden="true" />
                        ) : day.status === "sick_pause" ? (
                          <PauseCircle className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Clock
                            className="h-2.5 w-2.5 opacity-60"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted">
            {progress.consistencySummary}
          </p>

          {!progress.hasActivePlan ? (
            <div>
              <Link href="/onboarding">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-[44px] gap-1.5 border border-border"
                >
                  <span>Buat Rencana Lari</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          ) : null}

          {showConsistencyTable && progress.consistency.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Minggu</th>
                    {progress.hasActivePlan ? (
                      <>
                        <th className="px-3 py-2 font-semibold">Selesai</th>
                        <th className="px-3 py-2 font-semibold">Total Sesi</th>
                        <th className="px-3 py-2 font-semibold">Persentase</th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2 font-semibold">Jumlah Lari</th>
                        <th className="px-3 py-2 font-semibold">Total Jarak</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {progress.consistency.map((w) => (
                    <tr key={w.weekIndex}>
                      <td className="px-3 py-2 font-semibold">
                        Minggu {w.weekIndex}
                      </td>
                      {progress.hasActivePlan ? (
                        <>
                          <td className="px-3 py-2 tabular-nums">
                            {w.completedCount}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {w.totalActiveCount}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {w.tier === "upcoming" ? "Mendatang" : `${w.pct}%`}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2 tabular-nums">
                            {w.completedCount} kali
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {(w.totalKm ?? 0).toFixed(1).replace(".", ",")} km
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </div>

      {/* Section 5: Weekly Coach Digest (FR-36) */}
      <section className="space-y-4 border-t border-border pt-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              Ringkasan Minggu {progress.weeklyDigest.weekIndex}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Evaluasi minggu berjalan dan fokus singkat untuk pekan berikutnya.
            </p>
          </div>
          {progress.weeklyDigest.showEvaluationBadge ? (
            <StickerChip variant="volt" className="px-2.5 py-0.5 text-[11px]">
              Evaluasi Minggu
            </StickerChip>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="border-l-2 border-zone-easy-strong pl-4 dark:border-zone-easy">
            <p className="text-xs font-semibold text-foreground">
              Capaian minggu ini
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {progress.weeklyDigest.achievement}
            </p>
          </div>
          <div className="border-l-2 border-accent pl-4">
            <p className="text-xs font-semibold text-foreground">
              Satu fokus perbaikan
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {progress.weeklyDigest.focusImprovement}
            </p>
          </div>
          <div className="border-l-2 border-secondary pl-4">
            <p className="text-xs font-semibold text-foreground">
              Pratinjau minggu depan
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {progress.weeklyDigest.nextWeekPreview}
            </p>
          </div>
        </div>
      </section>

      {/* Section 6 & 7: 180-Day Heart Rate Zone Distribution + Estimated Aerobic Capacity (FR-34) */}
      <div className="grid grid-cols-1 gap-8 border-t border-border pt-7 lg:grid-cols-12 lg:gap-10">
        <section className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                Distribusi zona detak jantung
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Rekap porsi intensitas selama 180 hari terakhir dari jam tangan.
              </p>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowHrZonesTable((prev) => !prev)}
              className="min-h-[44px] shrink-0 gap-1.5 border border-border"
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showHrZonesTable ? "Sembunyikan tabel" : "Lihat tabel"}
              </span>
            </Button>
          </div>

          {/* Stacked multi-zone horizontal bar */}
          {totalHrZonePct > 0 ? (
            <div
              className="flex h-3.5 w-full overflow-hidden rounded-full bg-surface-3"
              aria-hidden="true"
            >
              {progress.hrZoneDistribution.map((zone) => {
                if (zone.pct <= 0) return null;
                const segColor =
                  zone.zoneNumber <= 2
                    ? "bg-zone-easy-strong dark:bg-zone-easy"
                    : zone.zoneNumber === 3
                      ? "bg-zone-steady-strong dark:bg-zone-steady"
                      : zone.zoneNumber === 4
                        ? "bg-zone-tempo-strong dark:bg-zone-tempo"
                        : "bg-zone-hard-strong dark:bg-zone-hard";
                return (
                  <div
                    key={zone.zoneNumber}
                    style={{ width: `${zone.pct}%` }}
                    className={`h-full border-r border-background last:border-r-0 ${segColor}`}
                    title={`${zone.label}: ${zone.pct}%`}
                  />
                );
              })}
            </div>
          ) : null}

          {/* Labeled rows for all zones so color is never the sole indicator */}
          <div className="divide-y divide-border">
            {progress.hrZoneDistribution.map((zone) => {
              const dotColor =
                zone.zoneNumber <= 2
                  ? "bg-zone-easy-strong dark:bg-zone-easy"
                  : zone.zoneNumber === 3
                    ? "bg-zone-steady-strong dark:bg-zone-steady"
                    : zone.zoneNumber === 4
                      ? "bg-zone-tempo-strong dark:bg-zone-tempo"
                      : "bg-zone-hard-strong dark:bg-zone-hard";
              return (
                <div
                  key={zone.zoneNumber}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-foreground">
                      {zone.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-muted tabular-nums">
                    <span>
                      {zone.minBpm}–{zone.maxBpm} bpm
                    </span>
                    <span className="font-semibold text-foreground">
                      {zone.pct}%
                    </span>
                    <span>({zone.minutes} menit)</span>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-sm leading-relaxed text-muted">
            {progress.hrZoneSummary}
          </p>

          {showHrZonesTable ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Zona</th>
                    <th className="px-3 py-2 font-semibold">Rentang</th>
                    <th className="px-3 py-2 font-semibold">Sesi</th>
                    <th className="px-3 py-2 font-semibold">Durasi</th>
                    <th className="px-3 py-2 font-semibold">Porsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {progress.hrZoneDistribution.map((z) => (
                    <tr key={z.zoneNumber}>
                      <td className="px-3 py-2 font-semibold">{z.label}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {z.minBpm}–{z.maxBpm} bpm
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {z.runsCount} kali
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        {z.minutes} menit
                      </td>
                      <td className="px-3 py-2 tabular-nums">{z.pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        <section className="flex flex-col justify-between gap-4 lg:col-span-5">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                Kapasitas Aerobik (VO2max)
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Perkiraan efisiensi tubuh mengolah oksigen saat berlari.
              </p>
            </div>

            <div className="flex items-baseline justify-between gap-4 border-y border-border py-5">
              <div>
                <p className="text-xs font-medium text-muted">
                  Estimasi saat ini
                </p>
                <p className="mt-1 text-5xl font-extrabold tracking-tight text-foreground tabular-nums">
                  {progress.estimatedVo2max.value !== null
                    ? progress.estimatedVo2max.value.toFixed(1)
                    : "—"}
                </p>
              </div>
              <StickerChip variant="volt">
                {progress.estimatedVo2max.category}
              </StickerChip>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted">
            {progress.estimatedVo2max.summary}
          </p>
        </section>
      </div>

      {/* Section 8: Race Time Predictions (Aligned list, FR-40 & FR-49b) */}
      <section className="space-y-4 border-t border-border pt-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              Perkiraan waktu finis lomba
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Estimasi rentang waktu jalan raya dari hasil lomba atau kecepatan
              lari santai terkini.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!progress.predictionsDisabledReason ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setRaceOpen(true)}
                  className="min-h-[44px] gap-1.5"
                >
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Catat Hasil Lomba</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPredictionTable((prev) => !prev)}
                  className="min-h-[44px] gap-1.5 border border-border"
                >
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {showPredictionTable ? "Sembunyikan tabel" : "Lihat tabel"}
                  </span>
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {progress.predictionsDisabledReason ? (
          <p className="rounded-xl bg-surface-2 p-4 text-sm leading-relaxed text-muted">
            {progress.predictionsDisabledReason}
          </p>
        ) : (
          <>
            <div className="divide-y divide-border border-y border-border">
              {progress.predictions.map((pred) => (
                <div
                  key={pred.label}
                  className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12 sm:items-center"
                >
                  <div className="flex items-center gap-2.5 sm:col-span-4">
                    <span className="inline-block h-2 w-2 rounded-full bg-secondary" />
                    <span className="text-sm font-bold text-foreground">
                      {pred.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-4 sm:col-span-8 sm:justify-end sm:gap-8">
                    <div className="text-left sm:text-right">
                      <span className="block text-[11px] text-muted">
                        Target Aman
                      </span>
                      <span className="text-base font-bold text-foreground tabular-nums">
                        {formatTimeHmsId(pred.conservativeTimeS)}
                      </span>
                    </div>
                    <div className="text-left sm:text-right">
                      <span className="block text-[11px] text-muted">
                        Perkiraan Utama
                      </span>
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {formatTimeHmsId(pred.expectedTimeS)}
                      </span>
                    </div>
                    <div className="text-left sm:text-right">
                      <span className="block text-[11px] text-muted">
                        Paling Cepat
                      </span>
                      <span className="text-sm text-muted tabular-nums">
                        {formatTimeHmsId(pred.optimisticTimeS)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-sm leading-relaxed text-muted">
              {progress.predictionSummary}
            </p>
          </>
        )}

        {showPredictionTable ? (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Jarak</th>
                  <th className="px-3 py-2 font-semibold">Paling Cepat</th>
                  <th className="px-3 py-2 font-semibold">Target Aman</th>
                  <th className="px-3 py-2 font-semibold">Dasar Hitungan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {progress.predictions.map((pred) => (
                  <tr key={pred.label}>
                    <td className="px-3 py-2 font-semibold">{pred.label}</td>
                    <td className="px-3 py-2 tabular-nums">
                      {formatTimeHmsId(pred.optimisticTimeS)}
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {formatTimeHmsId(pred.conservativeTimeS)}
                    </td>
                    <td className="px-3 py-2">{pred.model}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {/* Section 9: Personal Records (FR-44) — clean typographic strip */}
      <section className="space-y-4 border-t border-border pt-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              Rekor pribadi (5K · 10K · 21K)
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Catatan waktu tercepat dari jarak penuh atau segmen lari yang
              valid.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/progress/compare" className="shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-[44px] gap-1.5"
              >
                <span>Bandingkan Dua Sesi</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
            <Link href="/progress/milestones" className="shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-[44px] gap-1.5"
              >
                <span>Lini Masa Pencapaian</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 sm:divide-x sm:divide-border">
          {progress.personalRecords.map((pr, idx) => (
            <div key={pr.distanceKey} className={idx > 0 ? "sm:pl-6" : ""}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Jarak {pr.distanceKey}
                </span>
                <span className="text-xs text-muted tabular-nums">
                  {pr.paceLabel}
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-foreground tabular-nums">
                {pr.bestTimeLabel}
              </p>
              <p className="mt-1 text-xs text-muted">
                {pr.achievedDateIso
                  ? `Tercatat ${pr.achievedDateIso} · ${pr.sourceLabel}`
                  : "Belum ada catatan jarak penuh/segmen yang memenuhi syarat."}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 10: Race Recap Gateway + Recent Preview */}
      <section className="space-y-4 border-t border-border pt-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-xl">
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              Rekap lomba &amp; riwayat event
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {progress.raceRecapStats.pbTrendSummary}
            </p>
          </div>
          <Link href="/progress/races" className="shrink-0">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="min-h-[44px] gap-1.5"
            >
              <span>Buka Halaman Rekap Lomba</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>

        {progress.raceReports.length > 0 ? (
          <div className="divide-y divide-border border-y border-border">
            {progress.raceReports.slice(0, 2).map((report) => (
              <div
                key={report.activityId}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StickerChip variant="volt" size="sm">
                      {report.distanceLabel}
                    </StickerChip>
                    {report.isPersonalBest ? (
                      <StickerChip variant="easy" size="sm">
                        Rekor Pribadi
                      </StickerChip>
                    ) : null}
                    <span className="text-muted tabular-nums">
                      {report.dateIso}
                    </span>
                  </div>
                  <p className="truncate text-sm font-bold text-foreground">
                    {report.raceName ?? `Lomba ${report.distanceLabel}`}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-base font-extrabold text-foreground">
                    {report.officialTimeLabel}
                  </p>
                  <p className="text-xs text-muted">{report.paceLabel}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl bg-surface-2 p-4 text-xs leading-relaxed text-muted">
            Belum ada lomba yang ditandai. Di halaman{" "}
            <strong className="text-foreground">Rekap Lomba</strong> kamu bisa
            mencatat lomba baru atau menandai riwayat lari dari jam tanganmu
            sebagai event resmi.
          </p>
        )}
      </section>

      <Sheet
        open={raceOpen}
        onOpenChange={setRaceOpen}
        title="Catat Hasil Lomba / Tes Terbaru"
      >
        <form onSubmit={handleSaveRaceResult} className="space-y-4 font-sans">
          <h3 className="text-lg font-bold text-foreground">
            Perbarui Prediksi dari Hasil Lomba
          </h3>
          <p className="text-xs leading-relaxed text-muted">
            Masukkan jarak dan catatan waktu lomba atau tes maksimal terbaru
            (mis. tes 30 menit atau 5K/10K). Prediksi lomba &amp; Kapasitas
            Aerobik akan diperbarui tanpa mengubah zona detak jantung kustom jam
            tanganmu.
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="quick-race-name"
              className="block text-xs font-semibold text-foreground"
            >
              Nama Lomba / Event (opsional)
            </label>
            <input
              id="quick-race-name"
              type="text"
              maxLength={120}
              value={raceName}
              onChange={(e) => setRaceName(e.target.value)}
              placeholder="Contoh: Jakarta Running Festival 10K"
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-foreground">
              Jarak Lomba / Tes
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "5K", meters: 5_000, defaultSec: 1_800 },
                { label: "10K", meters: 10_000, defaultSec: 3_600 },
                { label: "Half Marathon", meters: 21_097, defaultSec: 8_100 },
                { label: "Marathon", meters: 42_195, defaultSec: 17_100 },
              ].map((opt) => (
                <ChoicePill
                  key={opt.label}
                  active={raceDistanceM === opt.meters}
                  size="sm"
                  onClick={() => {
                    setRaceDistanceM(opt.meters);
                    setRaceSeconds(opt.defaultSec);
                  }}
                >
                  {opt.label}
                </ChoicePill>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-foreground">
              Waktu Finis
            </span>
            <DurationInputs
              idPrefix="race-result-time"
              totalSeconds={raceSeconds}
              onChange={(secs) => setRaceSeconds(Math.max(360, secs))}
              labels={{ hours: "Jam", minutes: "Menit", seconds: "Detik" }}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRaceOpen(false)}
              className="min-h-[44px]"
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={savingRace}
              className="min-h-[44px]"
            >
              {savingRace ? "Menyimpan..." : "Simpan & Hitung Ulang"}
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
