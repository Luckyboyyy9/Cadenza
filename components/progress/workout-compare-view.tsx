"use client";

import Link from "next/link";
import * as React from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  GitCompareArrows,
  Info,
  Table2,
  TrendingUp,
} from "lucide-react";
import { formatIsoDateShortId } from "@/lib/i18n/training-ui";
import {
  compareTwoWorkouts,
  suggestComparablePartners,
  type WorkoutComparisonCandidate,
} from "@/lib/training/comparison";
import { formatPaceSecPerKmId, formatTimeHmsId } from "@/lib/training/progress";
import { ProgressSubnav } from "@/components/progress/progress-subnav";
import { Button } from "@/components/ui/button";
import { ChoicePill } from "@/components/ui/choice-pill";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { StickerChip } from "@/components/ui/sticker-chip";

interface WorkoutCompareViewProps {
  candidates: WorkoutComparisonCandidate[];
  initialA?: string | null;
  initialB?: string | null;
  raceCount?: number;
}

function formatSignedDurationDelta(deltaS: number): string {
  if (deltaS === 0) return "Setara";
  const sign = deltaS > 0 ? "+" : "-";
  return `${sign}${formatTimeHmsId(Math.abs(deltaS))}`;
}

function formatSignedNumber(
  delta: number | null,
  unit: string,
  invertGood = false,
): { text: string; toneClass: string } {
  if (delta === null) {
    return { text: "—", toneClass: "text-muted" };
  }
  if (delta === 0) {
    return { text: `0 ${unit}`, toneClass: "text-muted" };
  }
  const sign = delta > 0 ? "+" : "";
  const isPositiveOutcome = invertGood ? delta < 0 : delta > 0;
  return {
    text: `${sign}${delta} ${unit}`,
    toneClass: isPositiveOutcome ? "text-zone-easy" : "text-warning",
  };
}

export function WorkoutCompareView({
  candidates,
  initialA = null,
  initialB = null,
  raceCount = 0,
}: WorkoutCompareViewProps) {
  const [selectedA, setSelectedA] = React.useState<string>(() => {
    if (initialA && candidates.some((c) => c.activityId === initialA)) {
      return initialA;
    }
    return candidates[0]?.activityId ?? "";
  });

  const [selectedB, setSelectedB] = React.useState<string>(() => {
    if (
      initialB &&
      initialB !== initialA &&
      candidates.some((c) => c.activityId === initialB)
    ) {
      return initialB;
    }
    const refId =
      initialA && candidates.some((c) => c.activityId === initialA)
        ? initialA
        : (candidates[0]?.activityId ?? "");
    const suggested = refId
      ? suggestComparablePartners(refId, candidates, 1)[0]
      : undefined;
    return suggested?.activityId ?? candidates[1]?.activityId ?? "";
  });

  const [showTrendTable, setShowTrendTable] = React.useState(false);

  const dropdownOptions = React.useMemo(
    () =>
      candidates.map((c) => {
        const terrainLabel = c.surface === "trail" ? "Trail" : "Road";
        const elevationLabel =
          c.elevationM != null && c.elevationM > 0 ? ` +${c.elevationM} m` : "";
        return {
          value: c.activityId,
          label: `${formatIsoDateShortId(c.dateIso)} · ${c.title}`,
          subtitle: `${c.categoryLabel} · ${terrainLabel}${elevationLabel} · ${c.distanceKm.toFixed(1).replace(".", ",")} km · ${c.paceLabel} · ${c.sourceLabel}`,
        };
      }),
    [candidates],
  );

  const sessionAObj = React.useMemo(
    () => candidates.find((c) => c.activityId === selectedA) ?? null,
    [candidates, selectedA],
  );
  const sessionBObj = React.useMemo(
    () => candidates.find((c) => c.activityId === selectedB) ?? null,
    [candidates, selectedB],
  );

  const suggestedPartners = React.useMemo(
    () =>
      selectedA ? suggestComparablePartners(selectedA, candidates, 4) : [],
    [selectedA, candidates],
  );

  const comparison = React.useMemo(() => {
    if (
      !sessionAObj ||
      !sessionBObj ||
      sessionAObj.activityId === sessionBObj.activityId
    ) {
      return null;
    }
    return compareTwoWorkouts({
      sessionA: sessionAObj,
      sessionB: sessionBObj,
      allCandidates: candidates,
    });
  }, [sessionAObj, sessionBObj, candidates]);

  const handleSelectA = (nextA: string) => {
    setSelectedA(nextA);
    if (nextA === selectedB) {
      const nextPartner = suggestComparablePartners(nextA, candidates, 1)[0];
      if (nextPartner) {
        setSelectedB(nextPartner.activityId);
      }
    }
  };

  if (candidates.length < 2) {
    return (
      <div className="space-y-6 pb-8">
        <ProgressSubnav active="compare" raceCount={raceCount} />
        <HeroSpotlight variant="accent" className="space-y-3">
          <StickerChip variant="outline" size="sm">
            Bandingkan Dua Sesi
          </StickerChip>
          <h2 className="font-display text-2xl font-extrabold text-foreground">
            Data belum cukup untuk membandingkan
          </h2>
          <p className="max-w-2xl font-sans text-sm leading-relaxed text-muted">
            Minimal diperlukan 2 aktivitas lari terverifikasi (minimal 500 m dan
            2 menit) untuk melakukan perbandingan performa berdampingan.
            Sinkronkan jam tangan atau catat latihan selesai terlebih dahulu.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link href="/profile">
              <Button variant="primary" size="default">
                Sinkronkan Jam Tangan
              </Button>
            </Link>
            <Link href="/progress">
              <Button variant="ghost" size="default">
                Kembali ke Ringkasan
              </Button>
            </Link>
          </div>
        </HeroSpotlight>
      </div>
    );
  }

  const distanceDeltaKm = comparison
    ? Math.round((comparison.deltaDistanceM / 1000) * 100) / 100
    : 0;
  const paceDeltaDisplay = comparison
    ? comparison.deltaPaceSecPerKm === 0
      ? { text: "Setara", toneClass: "text-muted" }
      : comparison.deltaPaceSecPerKm < 0
        ? {
            text: `${Math.abs(comparison.deltaPaceSecPerKm)} dtk/km lebih cepat`,
            toneClass: "text-zone-easy",
          }
        : {
            text: `${comparison.deltaPaceSecPerKm} dtk/km lebih lambat`,
            toneClass: "text-warning",
          }
    : { text: "—", toneClass: "text-muted" };

  const hrDeltaDisplay = comparison
    ? formatSignedNumber(comparison.deltaAvgHr, "bpm", true)
    : { text: "—", toneClass: "text-muted" };
  const cadenceDeltaDisplay = comparison
    ? formatSignedNumber(comparison.deltaCadenceSpm, "spm")
    : { text: "—", toneClass: "text-muted" };

  const pts = comparison?.progressionPoints ?? [];
  const paces = pts.map((p) => p.paceSecPerKm);
  const minPace = paces.length > 0 ? Math.min(...paces) - 10 : 240;
  const maxPace = paces.length > 0 ? Math.max(...paces) + 10 : 480;
  const paceSpan = Math.max(20, maxPace - minPace);

  const heroTitle = comparison
    ? comparison.comparabilityLevel === "different_category"
      ? `${comparison.sessionA.categoryLabel} vs ${comparison.sessionB.categoryLabel}`
      : comparison.deltaPaceSecPerKm <= -3
        ? `${Math.abs(comparison.deltaPaceSecPerKm)} dtk/km lebih cepat pada sesi terbaru`
        : comparison.deltaPaceSecPerKm >= 3
          ? `${comparison.deltaPaceSecPerKm} dtk/km lebih lambat pada sesi terbaru`
          : "Kecepatan setara antar dua sesi"
    : "";

  return (
    <div className="space-y-8 pb-10">
      <ProgressSubnav active="compare" raceCount={raceCount} />

      {/* Session Selectors */}
      <section
        aria-label="Pemilihan dua sesi latihan"
        className="space-y-4 border-t border-border pt-6"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="compare-session-a"
              className="block font-sans text-xs font-semibold text-muted"
            >
              Sesi Pertama
            </label>
            <CustomDropdown
              id="compare-session-a"
              ariaLabel="Pilih sesi pertama"
              searchable
              searchPlaceholder="Cari tanggal atau judul sesi..."
              value={selectedA}
              options={dropdownOptions}
              onChange={handleSelectA}
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="compare-session-b"
              className="block font-sans text-xs font-semibold text-muted"
            >
              Sesi Kedua
            </label>
            <CustomDropdown
              id="compare-session-b"
              ariaLabel="Pilih sesi kedua"
              searchable
              searchPlaceholder="Cari tanggal atau judul sesi..."
              value={selectedB}
              options={dropdownOptions}
              onChange={setSelectedB}
            />
          </div>
        </div>

        {suggestedPartners.length > 0 && (
          <div className="space-y-2">
            <p className="font-sans text-xs font-semibold text-muted">
              Saran pembanding terdekat untuk sesi pertama:
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestedPartners.map((partner) => {
                const isSelected = partner.activityId === selectedB;
                return (
                  <ChoicePill
                    key={partner.activityId}
                    active={isSelected}
                    tone="accent"
                    onClick={() => setSelectedB(partner.activityId)}
                    className="text-left"
                  >
                    <span>
                      {formatIsoDateShortId(partner.dateIso)} ·{" "}
                      {partner.categoryLabel} (
                      {partner.distanceKm.toFixed(1).replace(".", ",")} km ·{" "}
                      {partner.paceLabel})
                    </span>
                  </ChoicePill>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {selectedA === selectedB ? (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 font-sans text-sm text-foreground">
          Pilih dua aktivitas yang berbeda untuk melihat perbandingan
          berdampingan.
        </div>
      ) : comparison ? (
        <>
          {/* Hero Conclusion */}
          <HeroSpotlight variant="accent" className="space-y-3">
            <StickerChip
              variant={
                comparison.comparabilityLevel === "high"
                  ? "easy"
                  : comparison.comparabilityLevel === "partial"
                    ? "warning"
                    : "danger"
              }
              size="sm"
            >
              {comparison.comparabilityLevel === "high"
                ? "Kategori Sejenis · Sebanding"
                : comparison.comparabilityLevel === "partial"
                  ? "Kategori Sejenis · Perbandingan Parsial"
                  : "Kategori Latihan Berbeda"}
            </StickerChip>

            <h2 className="font-display text-2xl font-extrabold text-foreground sm:text-3xl">
              {heroTitle}
            </h2>
            <p className="max-w-3xl font-sans text-sm leading-relaxed text-muted">
              {comparison.conclusionText}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4">
              <div>
                <p className="font-sans text-xs text-muted">
                  Sesi Lama (Acuan)
                </p>
                <p className="mt-0.5 font-sans text-sm font-bold text-foreground">
                  {formatIsoDateShortId(comparison.sessionA.dateIso)}
                </p>
                <p className="font-sans text-xs text-muted">
                  {comparison.sessionA.sourceLabel}
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-muted">Sesi Terbaru</p>
                <p className="mt-0.5 font-sans text-sm font-bold text-foreground">
                  {formatIsoDateShortId(comparison.sessionB.dateIso)}
                </p>
                <p className="font-sans text-xs text-muted">
                  {comparison.sessionB.sourceLabel}
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-muted">Selisih Pace</p>
                <p
                  className={`mt-0.5 font-sans text-sm font-bold tabular-nums ${paceDeltaDisplay.toneClass}`}
                >
                  {paceDeltaDisplay.text}
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-muted">
                  Efisiensi Aerobik
                </p>
                <p className="mt-0.5 font-sans text-sm font-bold text-foreground tabular-nums">
                  {comparison.efficiencyDeltaPct !== null
                    ? `${comparison.efficiencyDeltaPct > 0 ? "+" : ""}${comparison.efficiencyDeltaPct}%`
                    : "—"}
                </p>
              </div>
            </div>

            {comparison.comparabilityWarning && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3 font-sans text-xs text-foreground">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <span>{comparison.comparabilityWarning}</span>
              </div>
            )}

            {comparison.hrExclusionNote && (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-border bg-surface-2 p-3 font-sans text-xs text-muted">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>{comparison.hrExclusionNote}</span>
              </div>
            )}
          </HeroSpotlight>

          {/* Side-by-side Metrics Table */}
          <section
            aria-label="Perbandingan metrik sesi"
            className="space-y-4 border-t border-border pt-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-foreground">
                  Perbandingan Metrik Utama
                </h2>
                <p className="font-sans text-xs text-muted">
                  Menampilkan data terukur yang tersedia dari masing-masing
                  sesi.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {comparison.sessionA.sessionId && (
                  <Link
                    href={`/plan/${comparison.sessionA.sessionId}`}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-border bg-surface px-3 font-sans text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
                  >
                    Buka Sesi Lama
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
                {comparison.sessionB.sessionId && (
                  <Link
                    href={`/plan/${comparison.sessionB.sessionId}`}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-border bg-surface px-3 font-sans text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
                  >
                    Buka Sesi Terbaru
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse font-sans text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted">
                    <th className="py-2.5 pr-3 font-semibold">Metrik</th>
                    <th className="px-3 py-2.5 font-semibold">
                      {formatIsoDateShortId(comparison.sessionA.dateIso)}{" "}
                      (Acuan)
                    </th>
                    <th className="px-3 py-2.5 font-semibold">
                      {formatIsoDateShortId(comparison.sessionB.dateIso)}{" "}
                      (Terbaru)
                    </th>
                    <th className="py-2.5 pl-3 text-right font-semibold">
                      Selisih
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Kategori & Sumber
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {comparison.sessionA.categoryLabel} ·{" "}
                      {comparison.sessionA.sourceLabel}
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {comparison.sessionB.categoryLabel} ·{" "}
                      {comparison.sessionB.sourceLabel}
                    </td>
                    <td className="py-3 pl-3 text-right text-xs text-muted">
                      {comparison.sessionA.sessionType ===
                      comparison.sessionB.sessionType
                        ? "Sejenis"
                        : "Berbeda"}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Jarak
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.distanceKm
                        .toFixed(2)
                        .replace(".", ",")}{" "}
                      km
                    </td>
                    <td className="px-3 py-3 font-semibold text-foreground tabular-nums">
                      {comparison.sessionB.distanceKm
                        .toFixed(2)
                        .replace(".", ",")}{" "}
                      km
                    </td>
                    <td className="py-3 pl-3 text-right text-muted tabular-nums">
                      {distanceDeltaKm > 0 ? "+" : ""}
                      {distanceDeltaKm.toFixed(2).replace(".", ",")} km
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Durasi
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.durationLabel}
                    </td>
                    <td className="px-3 py-3 font-semibold text-foreground tabular-nums">
                      {comparison.sessionB.durationLabel}
                    </td>
                    <td className="py-3 pl-3 text-right text-muted tabular-nums">
                      {formatSignedDurationDelta(comparison.deltaDurationS)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Average Pace
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.paceLabel}
                    </td>
                    <td className="px-3 py-3 font-semibold text-accent tabular-nums">
                      {comparison.sessionB.paceLabel}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-semibold tabular-nums ${paceDeltaDisplay.toneClass}`}
                    >
                      {paceDeltaDisplay.text}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Average Heart Rate
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.avgHr !== null
                        ? `${comparison.sessionA.avgHr} bpm`
                        : "—"}
                    </td>
                    <td className="px-3 py-3 font-semibold text-foreground tabular-nums">
                      {comparison.sessionB.avgHr !== null
                        ? `${comparison.sessionB.avgHr} bpm`
                        : "—"}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-semibold tabular-nums ${hrDeltaDisplay.toneClass}`}
                    >
                      {hrDeltaDisplay.text}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Max Heart Rate
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.maxHr !== null
                        ? `${comparison.sessionA.maxHr} bpm`
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionB.maxHr !== null
                        ? `${comparison.sessionB.maxHr} bpm`
                        : "—"}
                    </td>
                    <td className="py-3 pl-3 text-right text-muted tabular-nums">
                      {comparison.deltaMaxHr !== null
                        ? `${comparison.deltaMaxHr > 0 ? "+" : ""}${comparison.deltaMaxHr} bpm`
                        : "—"}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Cadence
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.avgCadenceSpm !== null
                        ? `${comparison.sessionA.avgCadenceSpm} spm`
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionB.avgCadenceSpm !== null
                        ? `${comparison.sessionB.avgCadenceSpm} spm`
                        : "—"}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-semibold tabular-nums ${cadenceDeltaDisplay.toneClass}`}
                    >
                      {cadenceDeltaDisplay.text}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      Total Tanjakan
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.elevationM !== null
                        ? `${comparison.sessionA.elevationM} m`
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionB.elevationM !== null
                        ? `${comparison.sessionB.elevationM} m`
                        : "—"}
                    </td>
                    <td className="py-3 pl-3 text-right text-muted tabular-nums">
                      {comparison.deltaElevationM !== null
                        ? `${comparison.deltaElevationM > 0 ? "+" : ""}${comparison.deltaElevationM} m`
                        : "—"}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-3 font-semibold text-foreground">
                      RPE
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionA.rpe !== null
                        ? `${comparison.sessionA.rpe}/10`
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-foreground tabular-nums">
                      {comparison.sessionB.rpe !== null
                        ? `${comparison.sessionB.rpe}/10`
                        : "—"}
                    </td>
                    <td className="py-3 pl-3 text-right text-muted tabular-nums">
                      {comparison.deltaRpe !== null
                        ? `${comparison.deltaRpe > 0 ? "+" : ""}${comparison.deltaRpe}`
                        : "—"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Row-by-row Split / Lap Comparison */}
          {comparison.splitRows.length > 0 && (
            <section
              aria-label="Perbandingan lap dan split"
              className="space-y-4 border-t border-border pt-6"
            >
              <div className="flex items-center gap-2">
                <GitCompareArrows
                  className="h-4 w-4 text-accent"
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-bold text-foreground">
                  Perbandingan Split ({comparison.lapModeLabel})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse font-sans text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-muted">
                      <th className="py-2 pr-3 font-semibold">Segmen</th>
                      <th className="px-3 py-2 font-semibold">
                        Pace (
                        {formatIsoDateShortId(comparison.sessionA.dateIso)})
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        Pace (
                        {formatIsoDateShortId(comparison.sessionB.dateIso)})
                      </th>
                      <th className="px-3 py-2 text-right font-semibold">
                        Selisih Pace
                      </th>
                      <th className="px-3 py-2 text-right font-semibold">
                        HR Lama
                      </th>
                      <th className="py-2 pl-3 text-right font-semibold">
                        HR Terbaru
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {comparison.splitRows.map((row) => (
                      <tr key={row.label}>
                        <td className="py-2 pr-3 font-semibold text-foreground">
                          {row.label}
                        </td>
                        <td className="px-3 py-2 text-muted tabular-nums">
                          {row.paceALabel}
                        </td>
                        <td className="px-3 py-2 font-semibold text-foreground tabular-nums">
                          {row.paceBLabel}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold tabular-nums ${
                            row.deltaPaceSec === null || row.deltaPaceSec === 0
                              ? "text-muted"
                              : row.deltaPaceSec < 0
                                ? "text-zone-easy"
                                : "text-warning"
                          }`}
                        >
                          {row.deltaPaceSec === null
                            ? "—"
                            : row.deltaPaceSec === 0
                              ? "0 dtk"
                              : row.deltaPaceSec < 0
                                ? `${row.deltaPaceSec} dtk`
                                : `+${row.deltaPaceSec} dtk`}
                        </td>
                        <td className="px-3 py-2 text-right text-muted tabular-nums">
                          {row.hrA !== null ? `${row.hrA} bpm` : "—"}
                        </td>
                        <td className="py-2 pl-3 text-right text-foreground tabular-nums">
                          {row.hrB !== null ? `${row.hrB} bpm` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Progression Trend Chart for Same-Category Runs */}
          <section
            aria-label="Grafik perkembangan kategori sesi"
            className="space-y-4 border-t border-border pt-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp
                  className="h-4 w-4 text-accent"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="font-display text-base font-bold text-foreground">
                    Perkembangan {comparison.sessionB.categoryLabel}
                  </h2>
                  <p className="font-sans text-xs text-muted">
                    Garis lebih tinggi berarti Average Pace lebih cepat.
                  </p>
                </div>
              </div>
              {pts.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setShowTrendTable((prev) => !prev)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 font-sans text-xs font-semibold text-foreground transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                >
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {showTrendTable ? "Lihat grafik" : "Lihat tabel"}
                </button>
              )}
            </div>

            {pts.length < 2 ? (
              <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-2 p-4 font-sans text-xs text-muted">
                <Activity
                  className="h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span>
                  Data belum cukup untuk grafik perkembangan pada kategori{" "}
                  {comparison.sessionB.categoryLabel} (baru tercatat{" "}
                  {pts.length} sesi).
                </span>
              </div>
            ) : showTrendTable ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse font-sans text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-muted">
                      <th className="py-2 pr-3 font-semibold">Tanggal</th>
                      <th className="px-3 py-2 font-semibold">Sesi</th>
                      <th className="px-3 py-2 text-right font-semibold">
                        Jarak
                      </th>
                      <th className="px-3 py-2 text-right font-semibold">
                        Average Pace
                      </th>
                      <th className="py-2 pl-3 text-right font-semibold">
                        Average HR
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pts.map((p) => (
                      <tr key={p.activityId}>
                        <td className="py-2 pr-3 text-muted">
                          {formatIsoDateShortId(p.dateIso)}
                        </td>
                        <td className="px-3 py-2 font-semibold text-foreground">
                          {p.title}
                        </td>
                        <td className="px-3 py-2 text-right text-foreground tabular-nums">
                          {p.distanceKm.toFixed(1).replace(".", ",")} km
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-accent tabular-nums">
                          {p.paceLabel}
                        </td>
                        <td className="py-2 pl-3 text-right text-muted tabular-nums">
                          {p.avgHr !== null ? `${p.avgHr} bpm` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <svg
                  viewBox="0 0 640 190"
                  role="img"
                  aria-label={`Grafik perkembangan pace ${comparison.sessionB.categoryLabel}`}
                  className="h-48 w-full min-w-[440px]"
                >
                  {[0, 0.5, 1].map((frac) => {
                    const y = 24 + frac * 124;
                    const labelPace = Math.round(minPace + frac * paceSpan);
                    return (
                      <g key={frac}>
                        <line
                          x1="56"
                          y1={y}
                          x2="616"
                          y2={y}
                          stroke="var(--border)"
                          strokeDasharray="3 3"
                        />
                        <text
                          x="48"
                          y={y + 4}
                          textAnchor="end"
                          fill="var(--muted)"
                          fontSize="10"
                        >
                          {formatPaceSecPerKmId(labelPace).replace(" /km", "")}
                        </text>
                      </g>
                    );
                  })}

                  <polyline
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={pts
                      .map((p, idx) => {
                        const x =
                          pts.length === 1
                            ? 336
                            : 72 + (idx / (pts.length - 1)) * 528;
                        const y =
                          24 + ((p.paceSecPerKm - minPace) / paceSpan) * 124;
                        return `${x},${y}`;
                      })
                      .join(" ")}
                  />

                  {pts.map((p, idx) => {
                    const x =
                      pts.length === 1
                        ? 336
                        : 72 + (idx / (pts.length - 1)) * 528;
                    const y =
                      24 + ((p.paceSecPerKm - minPace) / paceSpan) * 124;
                    const isHighlighted =
                      p.activityId === comparison.sessionA.activityId ||
                      p.activityId === comparison.sessionB.activityId;
                    return (
                      <g key={p.activityId}>
                        <circle
                          cx={x}
                          cy={y}
                          r={isHighlighted ? 5.5 : 3.5}
                          fill={isHighlighted ? "var(--volt)" : "var(--accent)"}
                          stroke="var(--surface)"
                          strokeWidth="1.5"
                        />
                        <text
                          x={x}
                          y="174"
                          textAnchor="middle"
                          fill="var(--muted)"
                          fontSize="10"
                        >
                          {p.dateIso.slice(5)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
