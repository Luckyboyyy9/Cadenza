"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Coffee,
  Flag,
  Flame,
  HeartPulse,
  Minus,
  MinusCircle,
  PauseCircle,
  PlusCircle,
  Table2,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { formatIsoDateShortId } from "@/lib/i18n/training-ui";
import { formatPaceSecPerKmId, formatTimeHmsId } from "@/lib/training/progress";
import type { FullProgressBundle } from "@/services/progress.service";
import { DurationInputs } from "@/components/onboarding/onboarding-fields";
import { ProgressSubnav } from "@/components/progress/progress-subnav";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { Sheet } from "@/components/ui/sheet";
import { StatBlock } from "@/components/ui/stat-block";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Toaster, toast } from "@/components/ui/toast";

interface ProgressDashboardProps {
  progress: FullProgressBundle;
}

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

  // Compute SVG polyline coordinates for easy pace trend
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

  return (
    <div className="space-y-4">
      <Toaster />

      {/* Sub-navigation: Ringkasan Latihan <-> Rekap Lomba */}
      <ProgressSubnav
        active="overview"
        raceCount={progress.raceReports.length}
      />

      {/* Hero Verdict Card: Answers "Am I improving?" in 3 seconds */}
      <BentoCard variant="accent" className="space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StickerChip variant={verdictChipVariant}>
                {progress.overallVerdict.badgeLabel}
              </StickerChip>
              <span className="font-mono text-[11px] font-semibold text-muted">
                Evaluasi 4 Minggu Terakhir
              </span>
            </div>
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
              {progress.overallVerdict.headline}
            </h2>
            <p className="text-xs leading-relaxed text-muted sm:text-sm">
              {progress.overallVerdict.explanation}
            </p>
          </div>
          <Link href="/progress/races" className="shrink-0">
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

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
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
              <div
                key={sig.id}
                className="flex flex-col justify-between gap-1 rounded-xl border border-border bg-surface-2 p-3"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
                    {sig.label}
                  </span>
                  <IconComp
                    className={`h-3.5 w-3.5 shrink-0 ${iconTone}`}
                    aria-hidden="true"
                  />
                </div>
                <p className="font-display text-lg font-extrabold text-foreground tabular-nums sm:text-xl">
                  {sig.value}
                </p>
                <p className="text-[11px] leading-snug text-muted tabular-nums">
                  {sig.deltaText}
                </p>
              </div>
            );
          })}
        </div>
      </BentoCard>
      {!progress.hasActivePlan ? (
        <BentoCard
          variant="accent"
          className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-zone-easy-strong dark:text-zone-easy"
              aria-hidden="true"
            />
            <div>
              <p className="font-sans text-sm font-bold text-foreground">
                {progress.totalActivitiesSynced} Catatan Lari dari Jam Tangan
                Sudah Masuk
              </p>
              <p className="mt-0.5 font-sans text-xs text-muted">
                Semua lari dari jam tanganmu sudah dirangkum di bawah. Jika
                ingin jadwal latihan otomatis sesuai target jarak atau lomba,
                buat rencana lari kapan saja.
              </p>
            </div>
          </div>
          <Link href="/onboarding" className="shrink-0">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="gap-1.5"
            >
              <span>Buat Rencana Lari</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </BentoCard>
      ) : null}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <BentoCard variant="inset" className="p-4">
          <StatBlock
            label={progress.hasActivePlan ? "Kepatuhan Jadwal" : "Minggu Aktif"}
            value={`${progress.consistencyPctOverall}`}
            unit="%"
          />
        </BentoCard>
        <BentoCard variant="inset" className="p-4">
          <StatBlock
            label="Total Lari"
            value={`${progress.totalActivitiesSynced}`}
            unit="kali"
          />
        </BentoCard>
        <BentoCard variant="inset" className="p-4">
          <StatBlock
            label="Total Jarak"
            value={progress.totalRunKm.toFixed(1).replace(".", ",")}
            unit="km"
          />
        </BentoCard>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-muted uppercase">
          Rentang Analisis
        </span>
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 1: Weekly Volume (Planned vs Actual) */}
        <BentoCard className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
                {progress.hasActivePlan
                  ? "Jarak Lari Mingguan (Target vs Terpenuhi)"
                  : "Jarak Lari 8 Minggu Terakhir"}
              </h2>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowVolumeTable((prev) => !prev)}
              className="gap-1.5 border border-border"
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showVolumeTable ? "Sembunyikan Tabel" : "Tabel Data"}
              </span>
            </Button>
          </div>

          {visibleVolume.length > 0 ? (
            <div className="space-y-2.5 rounded-xl border border-border bg-surface-2 p-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 360 158"
                role="img"
                aria-label="Grafik perbandingan volume lari mingguan rencana dan aktual"
                className="h-44 w-full overflow-visible"
              >
                <title>Volume Mingguan Rencana vs Aktual</title>
                {/* Horizontal gridlines + Y-axis labels */}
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
                            ? "stroke-border-strong/40"
                            : "stroke-border"
                        }
                        strokeWidth={tIdx === 2 ? "1.5" : "1"}
                        strokeDasharray={tIdx === 2 ? undefined : "3 3"}
                      />
                      <text
                        x="28"
                        y={yPos + 3}
                        textAnchor="end"
                        className="fill-muted font-mono text-[9px] tabular-nums"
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
                  const groupX = plotX + idx * slotW + slotW * 0.14;
                  const hasPlanned = progress.hasActivePlan && w.plannedKm > 0;
                  const barW = hasPlanned
                    ? Math.min(18, Math.max(8, slotW * 0.3))
                    : Math.min(26, Math.max(12, slotW * 0.52));
                  const planH = Math.round((w.plannedKm / maxVolumeKm) * 98);
                  const actualH = Math.round((w.actualKm / maxVolumeKm) * 98);
                  const actualTopY = 122 - actualH;
                  const centerLabelX = hasPlanned
                    ? groupX + barW + 1.5
                    : groupX + barW / 2;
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
                            x={groupX}
                            y={122 - planH}
                            width={barW}
                            height={Math.max(2, planH)}
                            rx="3"
                            className="fill-surface-3 stroke-border-strong/30"
                            strokeWidth="1"
                          />
                          <rect
                            x={groupX + barW + 3}
                            y={actualTopY}
                            width={barW}
                            height={Math.max(2, actualH)}
                            rx="3"
                            className="fill-primary"
                          />
                        </>
                      ) : (
                        <rect
                          x={groupX}
                          y={actualTopY}
                          width={barW}
                          height={Math.max(2, actualH)}
                          rx="3"
                          className={
                            w.isHistorical
                              ? "fill-secondary/80"
                              : "fill-primary"
                          }
                        />
                      )}
                      {w.actualKm > 0 ? (
                        <text
                          x={
                            hasPlanned
                              ? groupX + barW + 3 + barW / 2
                              : groupX + barW / 2
                          }
                          y={Math.max(12, actualTopY - 4)}
                          textAnchor="middle"
                          className="fill-foreground font-mono text-[8.5px] font-bold tabular-nums"
                        >
                          {w.actualKm.toFixed(0)}
                        </text>
                      ) : null}
                      <text
                        x={centerLabelX}
                        y="140"
                        textAnchor="middle"
                        className="fill-muted font-mono text-[8.5px]"
                      >
                        {axisLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {activeVolumePoint ? (
                <p className="rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-[11px] text-foreground tabular-nums">
                  <strong>
                    {activeVolumePoint.label ??
                      `Minggu ${activeVolumePoint.weekIndex}`}
                  </strong>
                  : {activeVolumePoint.actualKm.toFixed(1).replace(".", ",")} km
                  tercatat
                  {activeVolumePoint.plannedKm > 0
                    ? ` (target ${activeVolumePoint.plannedKm.toFixed(1).replace(".", ",")} km · ${activeVolumePoint.adherencePct}%)`
                    : activeVolumePoint.isHistorical
                      ? " (riwayat sebelum rencana)"
                      : ""}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted">
                {progress.hasActivePlan ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-xs border border-border-strong/30 bg-surface-3" />
                    Target Jadwal (km)
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-primary" />
                  Jarak Rencana Tercatat (km)
                </span>
                {visibleVolume.some((v) => v.isHistorical) ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-xs bg-secondary/80" />
                    Riwayat Jam Tangan
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          <p className="text-sm leading-relaxed text-foreground">
            {progress.volumeSummary}
          </p>

          {showVolumeTable && visibleVolume.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2">Minggu</th>
                    {progress.hasActivePlan ? (
                      <>
                        <th className="px-3 py-2">Tahap</th>
                        <th className="px-3 py-2">Target</th>
                      </>
                    ) : null}
                    <th className="px-3 py-2">Jarak Lari</th>
                    {progress.hasActivePlan ? (
                      <th className="px-3 py-2">Terpenuhi</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleVolume.map((w) => (
                    <tr key={w.weekIndex}>
                      <td className="px-3 py-2 font-bold">
                        Minggu {w.weekIndex}
                      </td>
                      {progress.hasActivePlan ? (
                        <>
                          <td className="px-3 py-2 uppercase">{w.phase}</td>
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
        </BentoCard>

        {/* Chart 2: Easy Pace & HR Efficiency Trend */}
        <BentoCard className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartPulse
                className="h-4 w-4 text-secondary"
                aria-hidden="true"
              />
              <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
                Kecepatan &amp; Detak Jantung Saat Lari Santai
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StickerChip variant={easyVerdictChipVariant} size="sm">
                {progress.easyTrendVerdictLabel}
              </StickerChip>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowTrendTable((prev) => !prev)}
                className="gap-1.5 border border-border"
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showTrendTable ? "Sembunyikan Tabel" : "Tabel Data"}
                </span>
              </Button>
            </div>
          </div>

          {trendPoints.length > 0 ? (
            <div className="space-y-2.5 rounded-xl border border-border bg-surface-2 p-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 360 152"
                role="img"
                aria-label="Grafik tren pace easy dan rata-rata detak jantung"
                className="h-40 w-full overflow-visible"
              >
                <title>Tren Pace Easy dan Detak Jantung</title>
                {/* Reference lines + left pace / right HR labels */}
                {[20, 62, 104].map((yPos, rIdx) => (
                  <line
                    key={yPos}
                    x1="44"
                    y1={yPos}
                    x2="316"
                    y2={yPos}
                    className={
                      rIdx === 2 ? "stroke-border-strong/30" : "stroke-border"
                    }
                    strokeWidth="1"
                    strokeDasharray={rIdx === 2 ? undefined : "3 3"}
                  />
                ))}
                <text
                  x="40"
                  y="24"
                  textAnchor="end"
                  className="fill-primary font-mono text-[8.5px] font-semibold tabular-nums"
                >
                  {formatPaceSecPerKmId(Math.round(minPace)).replace("/km", "")}
                </text>
                <text
                  x="40"
                  y="108"
                  textAnchor="end"
                  className="fill-muted font-mono text-[8.5px] tabular-nums"
                >
                  {formatPaceSecPerKmId(Math.round(maxPace)).replace("/km", "")}
                </text>
                {hrValues.length > 0 ? (
                  <>
                    <text
                      x="320"
                      y="24"
                      textAnchor="start"
                      className="fill-secondary font-mono text-[8.5px] font-semibold tabular-nums"
                    >
                      {Math.round(maxHr)}
                    </text>
                    <text
                      x="320"
                      y="108"
                      textAnchor="start"
                      className="fill-muted font-mono text-[8.5px] tabular-nums"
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
                    className="stroke-primary"
                    points={trendPoints
                      .map((p, idx) => {
                        const x =
                          48 +
                          (idx / Math.max(1, trendPoints.length - 1)) * 264;
                        // Faster pace (smaller sec/km) sits higher on the chart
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
                      className="cursor-pointer fill-primary stroke-surface"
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
                      className="fill-muted font-mono text-[8.5px]"
                    >
                      {formatIsoDateShortId(trendPoints[0]!.date)}
                    </text>
                    {trendPoints.length > 1 ? (
                      <text
                        x="312"
                        y="134"
                        textAnchor="end"
                        className="fill-muted font-mono text-[8.5px]"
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
                <p className="rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-[11px] text-foreground tabular-nums">
                  <strong>{formatIsoDateShortId(activeTrendPoint.date)}</strong>{" "}
                  · {activeTrendPoint.distanceKm.toFixed(1).replace(".", ",")}{" "}
                  km · {formatPaceSecPerKmId(activeTrendPoint.paceSecPerKm)}
                  {activeTrendPoint.avgHr
                    ? ` · ${activeTrendPoint.avgHr} denyut/menit`
                    : ""}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-primary" />
                  Kecepatan Lari Santai (kiri, atas = lebih cepat)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-secondary" />
                  Detak Jantung (kanan, denyut/menit)
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface-2 p-3 text-xs text-muted">
              <Activity className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Hubungkan jam tangan atau unggah file lari agar perkembangan
                kecepatan dan detak jantung otomatis terlihat.
              </span>
            </div>
          )}

          <p className="text-sm leading-relaxed text-foreground">
            {progress.easyTrendSummary}
          </p>

          {showTrendTable && trendPoints.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Jarak</th>
                    <th className="px-3 py-2">Kecepatan</th>
                    <th className="px-3 py-2">Setara Datar</th>
                    <th className="px-3 py-2">Detak Jantung</th>
                    <th className="px-3 py-2">Skor Tenaga</th>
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
                        {p.avgHr ? `${p.avgHr} denyut/menit` : "—"}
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
        </BentoCard>

        {/* Chart 2B: Banister Fitness / Fatigue / Form (CTL / ATL / TSB) */}
        <BentoCard className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame
                className="h-4 w-4 text-zone-tempo-strong dark:text-zone-tempo"
                aria-hidden="true"
              />
              <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
                Kondisi Tubuh &amp; Rasa Lelah
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <StickerChip
                variant={
                  progress.banister.formState === "fresh"
                    ? "easy"
                    : progress.banister.formState === "fatigued"
                      ? "hard"
                      : "steady"
                }
                className="text-[11px]"
              >
                {progress.banister.formLabel}
              </StickerChip>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowBanisterTable((prev) => !prev)}
                className="gap-1.5 border border-border"
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showBanisterTable ? "Sembunyikan Tabel" : "Tabel Data"}
                </span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-border bg-surface-2 p-2.5 text-center">
              <span className="block font-mono text-[10px] text-muted uppercase">
                Daya Tahan
              </span>
              <span className="mt-0.5 block font-mono text-base font-bold text-foreground tabular-nums">
                {progress.banister.currentCtl.toFixed(1)}
              </span>
              <span className="block text-[10px] text-muted tabular-nums">
                {progress.overallVerdict.ctlDelta28d >= 0.5
                  ? `+${progress.overallVerdict.ctlDelta28d.toFixed(1)} vs 28 hari lalu`
                  : progress.overallVerdict.ctlDelta28d <= -0.5
                    ? `${progress.overallVerdict.ctlDelta28d.toFixed(1)} vs 28 hari lalu`
                    : "6 minggu terakhir"}
              </span>
            </div>
            <div className="rounded-xl border border-border bg-surface-2 p-2.5 text-center">
              <span className="block font-mono text-[10px] text-muted uppercase">
                Beban Mingguan
              </span>
              <span className="mt-0.5 block font-mono text-base font-bold text-foreground tabular-nums">
                {progress.banister.currentAtl.toFixed(1)}
              </span>
              <span className="block text-[10px] text-muted">7 hari</span>
            </div>
            <div className="rounded-xl border border-border bg-surface-2 p-2.5 text-center">
              <span className="block font-mono text-[10px] text-muted uppercase">
                Kesiapan Tubuh
              </span>
              <span className="mt-0.5 block font-mono text-base font-bold text-foreground tabular-nums">
                {progress.banister.currentTsb >= 0
                  ? `+${progress.banister.currentTsb.toFixed(1)}`
                  : progress.banister.currentTsb.toFixed(1)}
              </span>
              <span className="block text-[10px] text-muted">
                {progress.banister.formLabel}
              </span>
            </div>
          </div>

          {progress.banister.series.length >= 2 ? (
            <div className="rounded-xl border border-border bg-surface-2 p-3">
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
                      className="stroke-border-strong/30"
                      strokeWidth="1"
                    />
                    <text
                      x="28"
                      y="24"
                      textAnchor="end"
                      className="fill-muted font-mono text-[8.5px] tabular-nums"
                    >
                      {Math.round(maxLoadVal)}
                    </text>
                    <text
                      x="28"
                      y="108"
                      textAnchor="end"
                      className="fill-muted font-mono text-[8.5px] tabular-nums"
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
                      className="fill-muted font-mono text-[8.5px]"
                    >
                      28 hari lalu
                    </text>
                    <text
                      x="348"
                      y="122"
                      textAnchor="end"
                      className="fill-muted font-mono text-[8.5px]"
                    >
                      Hari ini
                    </text>
                  </svg>
                );
              })()}
              <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-secondary" />
                  Daya Tahan (6 minggu terakhir)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-1 w-4 rounded-full bg-warning-strong dark:bg-warning" />
                  Rasa Lelah (7 hari terakhir)
                </span>
              </div>
            </div>
          ) : null}

          <p className="text-sm leading-relaxed text-foreground">
            {progress.banister.summary}
          </p>

          {showBanisterTable ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Skor Lari</th>
                    <th className="px-3 py-2">Daya Tahan</th>
                    <th className="px-3 py-2">Beban 7 Hari</th>
                    <th className="px-3 py-2">Kesiapan</th>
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
        </BentoCard>

        {/* Chart 3: 12-Week Consistency Matrix */}
        <BentoCard className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarCheck2
                className="h-4 w-4 text-zone-easy-strong dark:text-zone-easy"
                aria-hidden="true"
              />
              <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
                {progress.hasActivePlan
                  ? "Kepatuhan Jadwal Mingguan"
                  : "Kebiasaan Lari 8 Minggu Terakhir"}
              </h2>
            </div>

            {progress.consistency.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowConsistencyTable((prev) => !prev)}
                className="gap-1.5 border border-border"
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showConsistencyTable ? "Sembunyikan Tabel" : "Tabel Data"}
                </span>
              </Button>
            ) : null}
          </div>

          <p className="font-mono text-xs font-semibold text-foreground">
            {progress.calendarHeatmap.targetStreakSummary}
          </p>

          {/* FR-41: 8-week adherence percentage bar chart */}
          {progress.calendarHeatmap.eightWeekBars.length > 0 ? (
            <div className="rounded-xl border border-border bg-surface-2 p-3">
              <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
                Grafik Persentase Kepatuhan 8 Minggu Terakhir
              </p>
              <div className="flex h-24 items-end gap-1.5">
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
                      <span className="font-mono text-[10px] text-muted tabular-nums">
                        {bar.tier === "upcoming" ? "—" : `${bar.pct}%`}
                      </span>
                      <div className="flex h-14 w-full items-end rounded-md bg-surface px-1 py-0.5">
                        <div
                          style={{ height: `${barHeight}%` }}
                          className={`w-full rounded-sm ${barColor}`}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-muted tabular-nums">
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

          {/* FR-41: 12-week daily status calendar heatmap */}
          <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
                Peta Kalender Harian 12 Minggu
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted">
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

            <div className="grid grid-cols-7 gap-1 font-mono text-[9px] text-muted uppercase">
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

          <p className="text-sm leading-relaxed text-foreground">
            {progress.consistencySummary}
          </p>

          {!progress.hasActivePlan ? (
            <div>
              <Link href="/onboarding">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 border border-border"
                >
                  <span>Buat Rencana Lari</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          ) : null}

          {showConsistencyTable && progress.consistency.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2">Minggu</th>
                    {progress.hasActivePlan ? (
                      <>
                        <th className="px-3 py-2">Selesai</th>
                        <th className="px-3 py-2">Total Sesi</th>
                        <th className="px-3 py-2">Persentase</th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2">Jumlah Lari</th>
                        <th className="px-3 py-2">Total Jarak</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {progress.consistency.map((w) => (
                    <tr key={w.weekIndex}>
                      <td className="px-3 py-2 font-bold">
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
        </BentoCard>
      </div>

      {/* Weekly Coach Digest (FR-36) */}
      <BentoCard variant="inset" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck2
              className="h-4 w-4 text-secondary"
              aria-hidden="true"
            />
            <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
              Ringkasan Mingguan (Minggu {progress.weeklyDigest.weekIndex})
            </h2>
          </div>
          {progress.weeklyDigest.showEvaluationBadge ? (
            <StickerChip variant="volt" className="px-2 py-0.5 text-[10px]">
              Evaluasi Minggu
            </StickerChip>
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-3">
            <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
              Capaian Minggu Ini
            </p>
            <p className="mt-1 leading-relaxed text-foreground">
              {progress.weeklyDigest.achievement}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3">
            <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
              Satu Fokus Perbaikan
            </p>
            <p className="mt-1 leading-relaxed text-foreground">
              {progress.weeklyDigest.focusImprovement}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3">
            <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
              Pratinjau Minggu Depan
            </p>
            <p className="mt-1 leading-relaxed text-foreground">
              {progress.weeklyDigest.nextWeekPreview}
            </p>
          </div>
        </div>
      </BentoCard>

      {/* Chart 4: 180-Day Heart Rate Zone Distribution + Estimated Aerobic Capacity (VO2max) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <BentoCard className="space-y-3.5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartPulse
                className="h-4 w-4 text-zone-hard-strong dark:text-zone-hard"
                aria-hidden="true"
              />
              <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
                Distribusi Zona Detak Jantung (180 Hari)
              </h2>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowHrZonesTable((prev) => !prev)}
              className="gap-1.5 border border-border"
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showHrZonesTable ? "Sembunyikan Tabel" : "Tabel Data"}
              </span>
            </Button>
          </div>

          <div className="space-y-2">
            {progress.hrZoneDistribution.map((zone) => {
              const barColor =
                zone.zoneNumber <= 2
                  ? "bg-zone-easy-strong dark:bg-zone-easy"
                  : zone.zoneNumber === 3
                    ? "bg-zone-steady-strong dark:bg-zone-steady"
                    : zone.zoneNumber === 4
                      ? "bg-zone-tempo-strong dark:bg-zone-tempo"
                      : "bg-zone-hard-strong dark:bg-zone-hard";
              return (
                <div key={zone.zoneNumber} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {zone.label}
                    </span>
                    <span className="font-mono text-[11px] text-muted tabular-nums">
                      {zone.minBpm}–{zone.maxBpm} denyut/menit · {zone.pct}% (
                      {zone.minutes} menit)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
                    <div
                      style={{ width: `${zone.pct}%` }}
                      className={`h-full rounded-full ${barColor}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-sm leading-relaxed text-foreground">
            {progress.hrZoneSummary}
          </p>

          {showHrZonesTable ? (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-surface-2 text-muted">
                  <tr>
                    <th className="px-3 py-2">Zona</th>
                    <th className="px-3 py-2">Rentang</th>
                    <th className="px-3 py-2">Sesi</th>
                    <th className="px-3 py-2">Durasi</th>
                    <th className="px-3 py-2">Porsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {progress.hrZoneDistribution.map((z) => (
                    <tr key={z.zoneNumber}>
                      <td className="px-3 py-2 font-bold">{z.label}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {z.minBpm}–{z.maxBpm} denyut/menit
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
        </BentoCard>

        <BentoCard className="flex flex-col justify-between gap-3.5 lg:col-span-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
                Kapasitas Aerobik (VO2max)
              </h2>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-border bg-surface-2 p-3.5">
              <div>
                <p className="font-mono text-[10px] font-bold tracking-wider text-muted uppercase">
                  Estimasi Saat Ini
                </p>
                <p className="mt-1 font-display text-4xl font-bold text-foreground tabular-nums">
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

          <p className="text-sm leading-relaxed text-foreground">
            {progress.estimatedVo2max.summary}
          </p>
        </BentoCard>
      </div>

      {/* Chart 5: Race Time Predictions */}
      <BentoCard className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
              Perkiraan Waktu Finis Lomba
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!progress.predictionsDisabledReason ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setRaceOpen(true)}
                  className="gap-1.5"
                >
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Catat Hasil Lomba</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPredictionTable((prev) => !prev)}
                  className="gap-1.5 border border-border"
                >
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {showPredictionTable ? "Sembunyikan Tabel" : "Tabel Data"}
                  </span>
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {progress.predictionsDisabledReason ? (
          <p className="rounded-xl border border-border bg-surface-2 p-3.5 text-sm leading-relaxed text-muted">
            {progress.predictionsDisabledReason}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {progress.predictions.map((pred) => (
                <div
                  key={pred.label}
                  className="rounded-xl border border-border bg-surface-2 p-3"
                >
                  <div className="flex items-center justify-between gap-1">
                    <StickerChip
                      variant="volt"
                      className="px-1.5 py-0.5 text-[9px] whitespace-nowrap sm:px-2 sm:text-[10px]"
                    >
                      {pred.label}
                    </StickerChip>
                    <Timer
                      className="h-3.5 w-3.5 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 font-mono text-sm font-bold text-foreground tabular-nums">
                    {formatTimeHmsId(pred.optimisticTimeS)} –{" "}
                    {formatTimeHmsId(pred.conservativeTimeS)}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted tabular-nums">
                    Perkiraan utama {formatTimeHmsId(pred.expectedTimeS)}
                  </p>
                </div>
              ))}
            </div>

            <p className="text-sm leading-relaxed text-foreground">
              {progress.predictionSummary}
            </p>
          </>
        )}

        {showPredictionTable ? (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2">Jarak</th>
                  <th className="px-3 py-2">Paling Cepat</th>
                  <th className="px-3 py-2">Target Aman</th>
                  <th className="px-3 py-2">Dasar Hitungan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {progress.predictions.map((pred) => (
                  <tr key={pred.label}>
                    <td className="px-3 py-2 font-bold">{pred.label}</td>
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
      </BentoCard>

      {/* FR-44: Personal Records (5K, 10K, 21K) — informational, zero XP/confetti */}
      <BentoCard className="space-y-3.5">
        <div className="flex items-center gap-2">
          <Trophy
            className="h-4 w-4 text-zone-steady-strong dark:text-zone-steady"
            aria-hidden="true"
          />
          <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
            Rekor Pribadi (5K · 10K · 21K)
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {progress.personalRecords.map((pr) => (
            <div
              key={pr.distanceKey}
              className="rounded-xl border border-border bg-surface-2 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <StickerChip variant="volt" className="px-2 py-0.5 text-[10px]">
                  {pr.distanceKey}
                </StickerChip>
                <span className="font-mono text-[11px] text-muted tabular-nums">
                  {pr.paceLabel}
                </span>
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-foreground tabular-nums">
                {pr.bestTimeLabel}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {pr.achievedDateIso
                  ? `Tercatat ${pr.achievedDateIso} (${pr.sourceLabel})`
                  : "Belum ada catatan jarak penuh/segmen yang memenuhi syarat."}
              </p>
            </div>
          ))}
        </div>
      </BentoCard>

      {/* Race Recap Gateway + Recent Preview */}
      <BentoCard className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-secondary" aria-hidden="true" />
              <h2 className="font-mono text-xs font-bold tracking-wider text-muted uppercase">
                Rekap Lomba &amp; Riwayat Event
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-muted">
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
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {progress.raceReports.slice(0, 2).map((report) => (
              <div
                key={report.activityId}
                className="space-y-1.5 rounded-xl border border-border bg-surface-2 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StickerChip variant="volt" size="sm">
                      {report.distanceLabel}
                    </StickerChip>
                    {report.isPersonalBest ? (
                      <StickerChip variant="easy" size="sm">
                        Rekor Pribadi
                      </StickerChip>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    {report.dateIso}
                  </span>
                </div>
                <p className="truncate font-sans text-sm font-bold text-foreground">
                  {report.raceName ?? `Lomba ${report.distanceLabel}`}
                </p>
                <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono tabular-nums">
                  <span className="text-base font-extrabold text-foreground">
                    {report.officialTimeLabel}
                  </span>
                  <span className="text-[11px] text-muted">
                    {report.paceLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-surface-2 p-3.5 text-xs leading-relaxed text-muted">
            Belum ada lomba yang ditandai. Di halaman{" "}
            <strong className="text-foreground">Rekap Lomba</strong> kamu bisa
            mencatat lomba baru atau menandai riwayat lari dari jam tanganmu
            sebagai event resmi.
          </div>
        )}
      </BentoCard>

      <Sheet
        open={raceOpen}
        onOpenChange={setRaceOpen}
        title="Catat Hasil Lomba / Tes Terbaru"
      >
        <form onSubmit={handleSaveRaceResult} className="space-y-4 font-sans">
          <h3 className="font-display text-lg font-bold text-foreground">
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
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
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
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={raceDistanceM === opt.meters}
                  onClick={() => {
                    setRaceDistanceM(opt.meters);
                    setRaceSeconds(opt.defaultSec);
                  }}
                  className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    raceDistanceM === opt.meters
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                  }`}
                >
                  {opt.label}
                </button>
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
