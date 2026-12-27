"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Calendar,
  Flag,
  Gauge,
  HeartPulse,
  Mountain,
  Pencil,
  PlusCircle,
  Route,
  Search,
  Share2,
  Timer,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Watch,
} from "lucide-react";
import { INTEGRATIONS_UI_COPY } from "@/lib/i18n/integrations";
import { formatIsoDateShortId } from "@/lib/i18n/training-ui";
import {
  findIndonesianEventById,
  findIndonesianEventByName,
  getIndonesianEventsBySurface,
} from "@/lib/training/indonesia-events";
import { formatTimeHmsId } from "@/lib/training/progress";
import type {
  PersonalRecordItem,
  RaceRecapStats,
  RaceReportSummary,
  WatchRaceCandidate,
} from "@/lib/training/progress-v5";
import type { RaceSurface } from "@/types/training";
import { DurationInputs } from "@/components/onboarding/onboarding-fields";
import { ProgressSubnav } from "@/components/progress/progress-subnav";
import { ShareRaceCardSheet } from "@/components/progress/share-race-card-sheet";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { ChoicePill } from "@/components/ui/choice-pill";
import {
  CustomDropdown,
  type DropdownOption,
} from "@/components/ui/custom-dropdown";
import { DatePicker } from "@/components/ui/date-picker";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { Sheet } from "@/components/ui/sheet";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Textarea } from "@/components/ui/textarea";
import { Toaster, toast } from "@/components/ui/toast";

interface RaceRecapViewProps {
  raceReports: RaceReportSummary[];
  raceRecapStats: RaceRecapStats;
  watchRaceCandidates: WatchRaceCandidate[];
  personalRecords: PersonalRecordItem[];
  todayIso: string;
}

type CategoryFilter =
  "all" | "5K" | "10K" | "Half Marathon" | "Marathon" | "other";

const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function formatDateMediumId(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  const monthLabel = MONTHS_SHORT_ID[(m ?? 1) - 1] ?? "";
  return `${d} ${monthLabel} ${y}`;
}

function formatDeltaDuration(deltaSec: number): string {
  const absSec = Math.abs(Math.round(deltaSec));
  const minPart = Math.floor(absSec / 60);
  const secPart = absSec % 60;
  if (minPart > 0 && secPart > 0) {
    return `${minPart} menit ${secPart} detik`;
  }
  if (minPart > 0) {
    return `${minPart} menit`;
  }
  return `${secPart} detik`;
}

function resolveDistancePreset(distanceM: number): {
  preset: "5k" | "10k" | "21k" | "42k" | "custom";
  customKm: number;
} {
  if (Math.abs(distanceM - 5_000) <= 200) {
    return { preset: "5k", customKm: 5 };
  }
  if (Math.abs(distanceM - 10_000) <= 300) {
    return { preset: "10k", customKm: 10 };
  }
  if (Math.abs(distanceM - 21_097) <= 500) {
    return { preset: "21k", customKm: 21.1 };
  }
  if (Math.abs(distanceM - 42_195) <= 600) {
    return { preset: "42k", customKm: 42.2 };
  }
  return {
    preset: "custom",
    customKm: Math.max(3, Math.round((distanceM / 1000) * 10) / 10),
  };
}

export function RaceRecapView({
  raceReports,
  raceRecapStats,
  watchRaceCandidates,
  personalRecords,
  todayIso,
}: RaceRecapViewProps) {
  const router = useRouter();
  const [categoryFilter, setCategoryFilter] =
    React.useState<CategoryFilter>("all");
  const [selectedChartIdx, setSelectedChartIdx] = React.useState<number | null>(
    null,
  );
  const [busyActionId, setBusyActionId] = React.useState<string | null>(null);
  const [sharingRace, setSharingRace] =
    React.useState<RaceReportSummary | null>(null);

  // Sheet 1: Unified Manual Race Entry & Edit Modal
  const [raceSheetOpen, setRaceSheetOpen] = React.useState(false);
  const [editingRace, setEditingRace] =
    React.useState<RaceReportSummary | null>(null);
  const [surface, setSurface] = React.useState<RaceSurface>("road");
  const [selectedEventId, setSelectedEventId] = React.useState("__custom__");
  const [raceName, setRaceName] = React.useState("");
  const [raceDate, setRaceDate] = React.useState(todayIso);
  const [distancePreset, setDistancePreset] = React.useState<
    "5k" | "10k" | "21k" | "42k" | "custom"
  >("10k");
  const [customKm, setCustomKm] = React.useState(15);
  const [raceSeconds, setRaceSeconds] = React.useState(3_600);
  const [elevationGainM, setElevationGainM] = React.useState(0);
  const [notes, setNotes] = React.useState("");
  const [savingRace, setSavingRace] = React.useState(false);

  // Sheet 2: Tag Watch Run as Race
  const [tagOpen, setTagOpen] = React.useState(false);
  const [tagSearch, setTagSearch] = React.useState("");
  const [tagCustomName, setTagCustomName] = React.useState("");
  const [tagSurface, setTagSurface] = React.useState<RaceSurface>("road");

  const isWatchLocked =
    editingRace !== null &&
    editingRace.provider !== "manual" &&
    editingRace.activityId !== "snapshot-race-latest";

  const eventOptions = React.useMemo<DropdownOption[]>(() => {
    const customOpt: DropdownOption = {
      value: "__custom__",
      label: "Event Lainnya / Input Sendiri",
      subtitle: "Tulis nama event & jarak pilihanmu sendiri",
    };
    return [
      customOpt,
      ...getIndonesianEventsBySurface(surface).map((ev) => ({
        value: ev.id,
        label: ev.name,
        subtitle: `${ev.location} · ${ev.distances.map((d) => d.label).join("/")}`,
      })),
    ];
  }, [surface]);

  const effectiveDistanceM = React.useMemo(() => {
    if (distancePreset === "5k") return 5_000;
    if (distancePreset === "10k") return 10_000;
    if (distancePreset === "21k") return 21_097;
    if (distancePreset === "42k") return 42_195;
    return Math.round(Math.min(200, Math.max(3, customKm)) * 1000);
  }, [distancePreset, customKm]);

  const filteredReports = React.useMemo(() => {
    if (categoryFilter === "all") return raceReports;
    if (categoryFilter === "other") {
      return raceReports.filter(
        (r) =>
          !["5K", "10K", "Half Marathon", "Marathon"].includes(r.distanceLabel),
      );
    }
    return raceReports.filter((r) => r.distanceLabel === categoryFilter);
  }, [raceReports, categoryFilter]);

  const categoryCounts = React.useMemo(() => {
    const counts = {
      all: raceReports.length,
      "5K": 0,
      "10K": 0,
      "Half Marathon": 0,
      Marathon: 0,
      other: 0,
    };
    for (const r of raceReports) {
      if (r.distanceLabel === "5K") counts["5K"] += 1;
      else if (r.distanceLabel === "10K") counts["10K"] += 1;
      else if (r.distanceLabel === "Half Marathon")
        counts["Half Marathon"] += 1;
      else if (r.distanceLabel === "Marathon") counts.Marathon += 1;
      else counts.other += 1;
    }
    return counts;
  }, [raceReports]);

  // Progression line chart applies when comparing apples-to-apples at the same distance
  const chartSeries = React.useMemo(() => {
    const groups = new Map<string, RaceReportSummary[]>();
    for (const r of filteredReports) {
      const list = groups.get(r.distanceLabel) ?? [];
      list.push(r);
      groups.set(r.distanceLabel, list);
    }

    if (categoryFilter !== "all" && categoryFilter !== "other") {
      const list = filteredReports.slice().reverse();
      return { label: categoryFilter, points: list };
    }

    let bestLabel = "";
    let bestList: RaceReportSummary[] = [];
    for (const [label, list] of groups.entries()) {
      if (list.length >= 2 && list.length > bestList.length) {
        bestLabel = label;
        bestList = list;
      }
    }
    return {
      label: bestLabel,
      points: bestList.slice().reverse(),
    };
  }, [filteredReports, categoryFilter]);

  const openAddSheet = () => {
    setEditingRace(null);
    setSurface("road");
    setSelectedEventId("__custom__");
    setRaceName("");
    setRaceDate(todayIso);
    setDistancePreset("10k");
    setCustomKm(15);
    setRaceSeconds(3_600);
    setElevationGainM(0);
    setNotes("");
    setRaceSheetOpen(true);
  };

  const openEditSheet = (report: RaceReportSummary) => {
    setEditingRace(report);
    setSurface(report.surface);
    const matchedCatalog = report.raceName
      ? findIndonesianEventByName(report.raceName)
      : null;
    setSelectedEventId(matchedCatalog?.id ?? "__custom__");
    setRaceName(report.raceName ?? "");
    setRaceDate(report.dateIso || todayIso);
    const resolved = resolveDistancePreset(report.distanceM);
    setDistancePreset(resolved.preset);
    setCustomKm(resolved.customKm);
    setRaceSeconds(Math.max(360, report.officialTimeS));
    setElevationGainM(report.elevationM ?? 0);
    setNotes(report.notes ?? "");
    setRaceSheetOpen(true);
  };

  const handleSelectCatalogEvent = (evId: string) => {
    setSelectedEventId(evId);
    if (evId === "__custom__") return;
    const ev = findIndonesianEventById(evId);
    if (!ev) return;
    setRaceName(ev.name);
    if (isWatchLocked) return;
    const firstDist = ev.distances[0];
    if (firstDist) {
      const resolved = resolveDistancePreset(firstDist.distanceM);
      setDistancePreset(resolved.preset);
      setCustomKm(resolved.customKm);
      if (firstDist.elevationGainM !== undefined) {
        setElevationGainM(firstDist.elevationGainM);
      }
    }
  };

  const handleSubmitRaceSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRace) return;
    setSavingRace(true);
    try {
      const isCreate =
        editingRace === null ||
        editingRace.activityId === "snapshot-race-latest";

      const res = await fetch("/api/progress/race-result", {
        method: isCreate ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isCreate
            ? {
                distanceM: effectiveDistanceM,
                timeS: Math.max(360, raceSeconds),
                raceName: raceName.trim() || null,
                raceDate,
                surface,
                elevationGainM:
                  surface === "trail" && elevationGainM > 0
                    ? elevationGainM
                    : null,
                notes: notes.trim() || null,
              }
            : {
                activityId: editingRace.activityId,
                isRace: true,
                raceName: raceName.trim() || null,
                surface,
                notes: notes.trim() || null,
                ...(!isWatchLocked
                  ? {
                      raceDate,
                      distanceM: effectiveDistanceM,
                      timeS: Math.max(360, raceSeconds),
                      elevationGainM:
                        surface === "trail" && elevationGainM > 0
                          ? elevationGainM
                          : null,
                    }
                  : {}),
              },
        ),
      });

      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menyimpan data lomba.");
        return;
      }

      setRaceSheetOpen(false);
      setEditingRace(null);
      toast.success(
        json.message ??
          (isCreate
            ? "Catatan lomba tersimpan."
            : "Perubahan detail lomba berhasil disimpan."),
      );
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat menyimpan data lomba.");
    } finally {
      setSavingRace(false);
    }
  };

  const handleTagWatchRun = async (candidate: WatchRaceCandidate) => {
    if (busyActionId) return;
    setBusyActionId(candidate.activityId);
    try {
      const res = await fetch("/api/progress/race-result", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityId: candidate.activityId,
          isRace: true,
          raceName: tagCustomName.trim() || null,
          surface: tagSurface,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menandai aktivitas sebagai lomba.");
        return;
      }
      setTagCustomName("");
      setTagOpen(false);
      toast.success(json.message ?? "Aktivitas ditambahkan ke Rekap Lomba.");
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat memperbarui aktivitas.");
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRemoveRace = async (report: RaceReportSummary) => {
    if (busyActionId) return;
    setBusyActionId(report.activityId);
    try {
      const res = await fetch(
        `/api/progress/race-result?activityId=${encodeURIComponent(report.activityId)}`,
        { method: "DELETE" },
      );
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal memperbarui daftar lomba.");
        return;
      }
      toast.success(json.message ?? "Lomba diperbarui.");
      router.refresh();
    } catch {
      toast.error("Koneksi bermasalah saat menghapus tanda lomba.");
    } finally {
      setBusyActionId(null);
    }
  };

  const filteredCandidates = React.useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return watchRaceCandidates;
    return watchRaceCandidates.filter(
      (c) =>
        c.dateIso.includes(q) ||
        c.distanceLabel.toLowerCase().includes(q) ||
        `${c.distanceKm}`.includes(q) ||
        c.paceLabel.toLowerCase().includes(q),
    );
  }, [watchRaceCandidates, tagSearch]);

  const filterChips: Array<{ id: CategoryFilter; label: string }> = [
    { id: "all", label: `Semua (${categoryCounts.all})` },
    {
      id: "5K",
      label: categoryCounts["5K"] > 0 ? `5K (${categoryCounts["5K"]})` : "5K",
    },
    {
      id: "10K",
      label:
        categoryCounts["10K"] > 0 ? `10K (${categoryCounts["10K"]})` : "10K",
    },
    {
      id: "Half Marathon",
      label:
        categoryCounts["Half Marathon"] > 0
          ? `Half Marathon (${categoryCounts["Half Marathon"]})`
          : "Half Marathon",
    },
    {
      id: "Marathon",
      label:
        categoryCounts.Marathon > 0
          ? `Marathon (${categoryCounts.Marathon})`
          : "Marathon",
    },
    {
      id: "other",
      label:
        categoryCounts.other > 0
          ? `Trail / Lainnya (${categoryCounts.other})`
          : "Trail / Lainnya",
    },
  ];

  return (
    <div className="space-y-5">
      <Toaster />

      <ProgressSubnav active="races" raceCount={raceReports.length} />

      {/* Editorial Hero Summary & Personal Records */}
      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <HeroSpotlight
          aria-label="Ringkasan perjalanan lomba"
          className="flex flex-col justify-between gap-5 lg:col-span-7"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-on-accent">
                  <Flag className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-base font-bold tracking-tight text-foreground">
                  Ringkasan Perjalanan Lomba
                </span>
              </div>
              {raceRecapStats.latestRaceDateIso ? (
                <StickerChip variant="outline" size="sm">
                  Terakhir:{" "}
                  {formatDateMediumId(raceRecapStats.latestRaceDateIso)}
                </StickerChip>
              ) : null}
            </div>

            <p className="font-display text-lg leading-snug font-bold text-foreground sm:text-xl">
              {raceRecapStats.pbTrendSummary}
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-x-3 gap-y-4 border-t border-border pt-5 sm:gap-x-8">
              <div className="flex flex-col justify-between gap-1">
                <p className="text-xs leading-snug font-semibold text-muted">
                  Total Lomba
                </p>
                <p className="mt-0.5 font-display text-2xl font-extrabold tracking-tight whitespace-nowrap text-foreground tabular-nums sm:text-4xl">
                  {raceRecapStats.totalRaces}
                </p>
              </div>
              <div className="flex flex-col justify-between gap-1">
                <p className="text-xs leading-snug font-semibold text-muted">
                  Jarak Terjauh
                </p>
                <p className="mt-0.5 font-display text-2xl font-extrabold tracking-tight whitespace-nowrap text-foreground tabular-nums sm:text-4xl">
                  {raceRecapStats.furthestKm > 0
                    ? `${raceRecapStats.furthestKm.toFixed(1).replace(".", ",")} km`
                    : "0 km"}
                </p>
              </div>
              <div className="flex flex-col justify-between gap-1">
                <p className="text-xs leading-snug font-semibold text-muted">
                  Dari Jam Tangan
                </p>
                <p className="mt-0.5 font-display text-2xl font-extrabold tracking-tight whitespace-nowrap text-foreground tabular-nums sm:text-4xl">
                  {raceReports.filter((r) => r.provider !== "manual").length}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openAddSheet}
                className="min-h-[44px] gap-1.5"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Catat Lomba Baru</span>
              </Button>
              {watchRaceCandidates.length > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setTagOpen(true)}
                  className="min-h-[44px] gap-1.5"
                >
                  <Watch className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Tandai dari Jam Tangan ({watchRaceCandidates.length})
                  </span>
                </Button>
              ) : null}
            </div>
          </div>
        </HeroSpotlight>

        {/* Personal Records Column (5K / 10K / 21K - Single Consolidated Source) */}
        <section className="flex flex-col justify-between gap-3 border-t border-border pt-6 lg:col-span-5 lg:border-t-0 lg:pt-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy
                className="h-4 w-4 text-zone-steady-strong dark:text-zone-steady"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold tracking-tight text-foreground">
                Rekor Pribadi Riwayat Lari
              </h2>
            </div>
            <span className="font-mono text-[11px] text-muted">
              5K · 10K · 21K
            </span>
          </div>

          <div className="divide-y divide-border border-y border-border">
            {personalRecords.map((pr) => (
              <div
                key={pr.distanceKey}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <StickerChip variant="volt" size="sm">
                      {pr.distanceKey}
                    </StickerChip>
                    <span className="font-mono text-[11px] font-medium text-muted tabular-nums">
                      {pr.paceLabel}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-muted">
                    {pr.achievedDateIso
                      ? `${formatDateMediumId(pr.achievedDateIso)} · ${pr.sourceLabel}`
                      : "Belum ada catatan memenuhi syarat"}
                  </p>
                </div>
                <p className="shrink-0 font-display text-2xl font-extrabold text-foreground tabular-nums">
                  {pr.bestTimeLabel}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Category Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {filterChips.map((chip) => {
            const active = categoryFilter === chip.id;
            return (
              <ChoicePill
                key={chip.id}
                active={active}
                size="sm"
                onClick={() => {
                  setCategoryFilter(chip.id);
                  setSelectedChartIdx(null);
                }}
              >
                {chip.label}
              </ChoicePill>
            );
          })}
        </div>
      </div>

      {/* Progression Chart (only shown when >= 2 same-distance races exist) */}
      {chartSeries.points.length >= 2 ? (
        <section className="space-y-3 border-t border-border pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="text-base font-bold tracking-tight text-foreground">
                Perkembangan Waktu Lomba ({chartSeries.label})
              </h2>
            </div>
            <span className="font-mono text-[11px] text-muted">
              Posisi lebih tinggi = finis lebih cepat
            </span>
          </div>

          {(() => {
            const pts = chartSeries.points;
            const times = pts.map((p) => p.officialTimeS);
            const fastest = Math.min(...times);
            const slowest = Math.max(...times);
            const pad = Math.max(30, Math.round((slowest - fastest) * 0.15));
            const minT = Math.max(60, fastest - pad);
            const maxT = slowest + pad;
            const span = Math.max(60, maxT - minT);
            const activePt =
              selectedChartIdx !== null && pts[selectedChartIdx]
                ? pts[selectedChartIdx]
                : pts[pts.length - 1]!;

            return (
              <div className="space-y-2.5 rounded-xl border border-border bg-surface-2 p-3">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 600 165"
                  role="img"
                  aria-label={`Grafik perkembangan waktu lomba ${chartSeries.label}`}
                  className="h-auto max-h-56 w-full overflow-visible"
                >
                  <title>{`Perkembangan Waktu Lomba ${chartSeries.label}`}</title>
                  {[24, 72, 120].map((yPos, idx) => (
                    <line
                      key={yPos}
                      x1="64"
                      y1={yPos}
                      x2="572"
                      y2={yPos}
                      className={
                        idx === 2 ? "stroke-border-strong/30" : "stroke-border"
                      }
                      strokeWidth="1"
                      strokeDasharray={idx === 2 ? undefined : "3 3"}
                    />
                  ))}
                  <text
                    x="56"
                    y="28"
                    textAnchor="end"
                    className="fill-accent font-mono text-[11px] font-semibold tabular-nums"
                  >
                    {formatTimeHmsId(minT)}
                  </text>
                  <text
                    x="56"
                    y="124"
                    textAnchor="end"
                    className="fill-muted font-mono text-[11px] tabular-nums"
                  >
                    {formatTimeHmsId(maxT)}
                  </text>

                  <polyline
                    fill="none"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="stroke-accent"
                    points={pts
                      .map((p, idx) => {
                        const x =
                          74 + (idx / Math.max(1, pts.length - 1)) * 488;
                        const norm = 1 - (p.officialTimeS - minT) / span;
                        const y = 120 - norm * 96;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(" ")}
                  />

                  {pts.map((p, idx) => {
                    const x = 74 + (idx / Math.max(1, pts.length - 1)) * 488;
                    const norm = 1 - (p.officialTimeS - minT) / span;
                    const y = 120 - norm * 96;
                    return (
                      <g
                        key={p.activityId}
                        onClick={() => setSelectedChartIdx(idx)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={x}
                          cy={y}
                          r={p.isPersonalBest ? "6" : "4.5"}
                          className="fill-accent stroke-surface"
                          strokeWidth="2"
                        />
                        <text
                          x={x}
                          y="146"
                          textAnchor="middle"
                          className="fill-muted font-mono text-[10.5px]"
                        >
                          {formatIsoDateShortId(p.dateIso)}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <p className="rounded-lg border border-border bg-surface px-3 py-2 font-mono text-[11px] text-foreground tabular-nums">
                  <strong>
                    {activePt.raceName ?? `Lomba ${activePt.distanceLabel}`}
                  </strong>{" "}
                  ({formatDateMediumId(activePt.dateIso)}) ·{" "}
                  {activePt.officialTimeLabel} · {activePt.paceLabel}
                </p>
              </div>
            );
          })()}
        </section>
      ) : null}

      {/* Race Timeline Cards */}
      {filteredReports.length > 0 ? (
        <div className="space-y-6">
          {filteredReports.map((report) => {
            const deltaImproved =
              report.deltaVsPreviousSec !== null &&
              report.deltaVsPreviousSec < -2;
            const deltaSlower =
              report.deltaVsPreviousSec !== null &&
              report.deltaVsPreviousSec > 2;
            const titleText =
              report.raceName ?? `Lomba ${report.distanceLabel}`;
            const isSyntheticSnapshot =
              report.activityId === "snapshot-race-latest";

            const hasSplitOrPredDetails =
              Boolean(report.predictedRangeLabel) ||
              Boolean(report.firstHalfPaceLabel && report.secondHalfPaceLabel);

            return (
              <section
                key={report.activityId}
                className="space-y-4 border-t border-border pt-6"
              >
                {/* Card Header + Edit & Remove Actions */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StickerChip variant="volt" size="sm">
                        {report.distanceLabel}
                      </StickerChip>
                      <span className="inline-flex min-h-[24px] items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 py-0.5 font-sans text-[11px] font-semibold text-muted">
                        {report.surface === "trail" ? (
                          <Mountain className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Route className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>
                          {report.surface === "trail"
                            ? "Trail (Lintas Alam)"
                            : "Road (Jalan Raya)"}
                        </span>
                      </span>
                      {report.isPersonalBest ? (
                        <StickerChip variant="easy" size="sm">
                          Rekor Pribadi
                        </StickerChip>
                      ) : null}
                      {report.hasLateHrDrift ? (
                        <StickerChip variant="steady" size="sm">
                          Detak Jantung Naik di Akhir
                        </StickerChip>
                      ) : null}
                    </div>

                    <div>
                      <h3 className="font-display text-lg leading-tight font-extrabold tracking-tight text-foreground sm:text-xl">
                        {titleText}
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-xs text-muted tabular-nums">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Calendar
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{formatDateMediumId(report.dateIso)}</span>
                        </span>
                        <span className="hidden sm:inline" aria-hidden="true">
                          ·
                        </span>
                        <span className="whitespace-nowrap">
                          Sumber:{" "}
                          {INTEGRATIONS_UI_COPY.providerLabels[
                            report.provider
                          ] ?? report.provider}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busyActionId === report.activityId}
                      onClick={() => setSharingRace(report)}
                      aria-label={`Buat kartu bagikan 9:16 untuk ${titleText}`}
                      className="min-h-[44px] gap-1.5"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kartu 9:16</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busyActionId === report.activityId}
                      onClick={() => openEditSheet(report)}
                      aria-label={`Edit detail ${titleText}`}
                      className="min-h-[44px] gap-1.5"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Button>

                    {!isSyntheticSnapshot ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyActionId === report.activityId}
                        onClick={() => handleRemoveRace(report)}
                        aria-label={
                          report.provider === "manual"
                            ? `Hapus catatan ${titleText}`
                            : `Lepas tanda lomba ${titleText}`
                        }
                        className="min-h-[44px] gap-1.5 border border-border text-muted hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="text-xs">
                          {report.provider === "manual"
                            ? "Hapus"
                            : "Lepas Tanda"}
                        </span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Comparison Delta Strip */}
                {report.deltaVsPreviousSec !== null ? (
                  <div
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                      deltaImproved
                        ? "border-zone-easy-strong/30 bg-zone-easy/15 text-foreground"
                        : deltaSlower
                          ? "border-warning-strong/30 bg-warning/10 text-foreground"
                          : "border-border bg-surface-2 text-muted"
                    }`}
                  >
                    {deltaImproved ? (
                      <TrendingUp
                        className="h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
                        aria-hidden="true"
                      />
                    ) : deltaSlower ? (
                      <TrendingDown
                        className="h-4 w-4 shrink-0 text-warning-strong dark:text-warning"
                        aria-hidden="true"
                      />
                    ) : (
                      <Timer
                        className="h-4 w-4 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {deltaImproved
                        ? `Lebih cepat ${formatDeltaDuration(report.deltaVsPreviousSec)} dibanding lomba ${report.distanceLabel} sebelumnya.`
                        : deltaSlower
                          ? `Lebih lambat ${formatDeltaDuration(report.deltaVsPreviousSec)} dibanding lomba ${report.distanceLabel} sebelumnya.`
                          : `Waktu setara dengan lomba ${report.distanceLabel} sebelumnya.`}
                    </span>
                  </div>
                ) : null}

                {/* Unified 4-Metric Telemetry Strip */}
                <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                      <Timer
                        className="h-3 w-3 text-accent"
                        aria-hidden="true"
                      />
                      <span>Waktu Resmi</span>
                    </span>
                    <p className="mt-1 font-display text-lg font-extrabold text-foreground tabular-nums">
                      {report.officialTimeLabel}
                    </p>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                      <Gauge
                        className="h-3 w-3 text-accent"
                        aria-hidden="true"
                      />
                      <span>Average Pace</span>
                    </span>
                    <p className="mt-1 font-display text-lg font-extrabold text-foreground tabular-nums">
                      {report.paceLabel}
                    </p>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                      <HeartPulse
                        className="h-3 w-3 text-muted"
                        aria-hidden="true"
                      />
                      <span>Average Heart Rate</span>
                    </span>
                    <p className="mt-1 font-display text-base font-extrabold whitespace-nowrap text-foreground tabular-nums sm:text-lg">
                      {report.avgHr ? (
                        <>
                          {report.avgHr}{" "}
                          <span className="text-xs font-semibold text-muted">
                            bpm
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </p>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                      <Mountain
                        className="h-3 w-3 text-muted"
                        aria-hidden="true"
                      />
                      <span>Total Tanjakan</span>
                    </span>
                    <p className="mt-1 font-display text-lg font-extrabold text-foreground tabular-nums">
                      {report.elevationM
                        ? `${report.elevationM} meter`
                        : "Datar"}
                    </p>
                  </div>
                </div>

                {/* Prediction & Split Comparison (only when data exists) */}
                {hasSplitOrPredDetails ? (
                  <div
                    className={`grid grid-cols-1 gap-3 ${
                      report.predictedRangeLabel && report.firstHalfPaceLabel
                        ? "sm:grid-cols-2"
                        : ""
                    }`}
                  >
                    {report.predictedRangeLabel ? (
                      <div className="border-l-2 border-border pl-3 text-xs">
                        <p className="text-xs font-semibold text-muted">
                          Waktu Resmi vs Prediksi Pra-Lomba
                        </p>
                        <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums">
                          {report.officialTimeLabel} · prediksi{" "}
                          {report.predictedRangeLabel}
                        </p>
                      </div>
                    ) : null}

                    {report.firstHalfPaceLabel && report.secondHalfPaceLabel ? (
                      <div className="border-l-2 border-border pl-3 text-xs">
                        <p className="text-xs font-semibold text-muted">
                          Paruh Pertama vs Paruh Kedua
                        </p>
                        <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums">
                          {report.firstHalfPaceLabel} →{" "}
                          {report.secondHalfPaceLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {report.splitSummaryLabel}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {report.fiveKmSplits.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted">
                      Pace per 5 km
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {report.fiveKmSplits.map((sp) => (
                        <span
                          key={sp.kmLabel}
                          className="rounded-lg border border-border bg-surface-2 px-2.5 py-1 font-mono text-[11px] text-foreground tabular-nums"
                        >
                          {sp.kmLabel}: {sp.paceLabel} ({sp.durationLabel})
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {report.notes ? (
                  <div className="border-l-2 border-border pl-3 text-xs leading-relaxed text-foreground">
                    <span className="font-semibold">Catatan: </span>
                    <span>{report.notes}</span>
                  </div>
                ) : null}

                <p className="border-l-2 border-accent/50 pl-3 text-xs leading-relaxed text-muted">
                  {report.nextBlockNote}
                </p>
              </section>
            );
          })}
        </div>
      ) : (
        <BentoCard className="space-y-3 py-8 text-center">
          <p className="font-display text-base font-bold text-foreground">
            {raceReports.length === 0
              ? "Belum Ada Lomba di Rekap Lomba"
              : "Tidak Ada Lomba di Kategori Ini"}
          </p>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-muted">
            {raceReports.length === 0
              ? "Catat lomba yang pernah kamu ikuti atau tandai lari dari jam tanganmu agar Cadenza bisa melacak progres waktu dan Rekor Pribadimu."
              : "Pilih kategori jarak lain atau catat lomba baru pada kategori ini."}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openAddSheet}
              className="min-h-[44px] gap-1.5"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Catat Lomba Baru</span>
            </Button>
            {watchRaceCandidates.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setTagOpen(true)}
                className="min-h-[44px] gap-1.5"
              >
                <Watch className="h-4 w-4" aria-hidden="true" />
                <span>Tandai dari Jam Tangan</span>
              </Button>
            ) : null}
          </div>
        </BentoCard>
      )}

      {/* Shortcut back to Progress Overview */}
      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => router.push("/progress")}
          className="min-h-[44px] gap-1.5 border border-border bg-surface"
        >
          <span>Lihat Ringkasan Latihan Mingguan</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      {/* Sheet 1: Unified Add / Edit Race Form */}
      <Sheet
        open={raceSheetOpen}
        onOpenChange={(open) => {
          setRaceSheetOpen(open);
          if (!open) setEditingRace(null);
        }}
        title={editingRace ? "Edit Detail Lomba" : "Catat Lomba Baru"}
      >
        <form onSubmit={handleSubmitRaceSheet} className="space-y-4 font-sans">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-foreground">
              {editingRace ? "Edit Detail Lomba" : "Catat Hasil Lomba"}
            </h3>
            {isWatchLocked && editingRace ? (
              <p className="rounded-xl border border-border bg-surface-2 p-3 text-xs leading-relaxed text-muted">
                Jarak ({editingRace.distanceLabel}), tanggal (
                {formatDateMediumId(editingRace.dateIso)}), dan waktu finis (
                {editingRace.officialTimeLabel}) mengikuti rekaman asli jam
                tangan. Kamu bebas memperbarui nama event, medan (Road/Trail),
                dan catatan lomba di bawah.
              </p>
            ) : null}
          </div>

          {/* Surface Selector */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: "road" as const,
                  label: "Road (Jalan Raya)",
                  icon: Route,
                },
                {
                  id: "trail" as const,
                  label: "Trail (Lintas Alam)",
                  icon: Mountain,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = surface === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSurface(opt.id);
                    setSelectedEventId("__custom__");
                  }}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? "border-primary bg-primary text-on-primary"
                      : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-foreground">
              Pilih Event Populer Indonesia (opsional)
            </span>
            <CustomDropdown
              searchable
              searchPlaceholder="Cari Borobudur, Maybank, Rinjani..."
              placeholder="Pilih event atau ketik sendiri di bawah"
              value={selectedEventId}
              options={eventOptions}
              onChange={handleSelectCatalogEvent}
              ariaLabel="Pilih event lari dari katalog"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="recap-race-name"
              className="block text-xs font-semibold text-foreground"
            >
              Nama Lomba / Event
            </label>
            <input
              id="recap-race-name"
              type="text"
              maxLength={120}
              value={raceName}
              onChange={(e) => setRaceName(e.target.value)}
              placeholder="Mis. Maybank Marathon 2026 atau Uji Coba 10K"
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            />
          </div>

          {!isWatchLocked ? (
            <>
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-foreground">
                  Jarak Lomba
                </span>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {(
                    [
                      { id: "5k", label: "5K", secs: 1_800 },
                      { id: "10k", label: "10K", secs: 3_600 },
                      { id: "21k", label: "Half Marathon", secs: 8_100 },
                      { id: "42k", label: "Marathon", secs: 17_100 },
                      { id: "custom", label: "Custom", secs: 5_400 },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={distancePreset === d.id}
                      onClick={() => {
                        setDistancePreset(d.id);
                        if (!editingRace) {
                          setRaceSeconds(d.secs);
                        }
                      }}
                      className={`min-h-[44px] cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        distancePreset === d.id
                          ? "border-primary bg-primary text-on-primary"
                          : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                {distancePreset === "custom" ? (
                  <div className="pt-1">
                    <label
                      htmlFor="recap-custom-km"
                      className="mb-1 block text-xs font-semibold text-muted"
                    >
                      Jarak pilihan (kilometer)
                    </label>
                    <input
                      id="recap-custom-km"
                      type="number"
                      min={3}
                      max={200}
                      step={0.1}
                      value={customKm}
                      onChange={(e) => setCustomKm(Number(e.target.value))}
                      className="min-h-[44px] w-full [appearance:textfield] rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm font-bold text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </div>
                ) : null}
              </div>

              <DatePicker
                id="recap-race-date"
                label="Tanggal Lomba"
                maxDate={todayIso}
                value={raceDate}
                onChange={setRaceDate}
              />

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-foreground">
                  Waktu Finis Resmi
                </span>
                <DurationInputs
                  idPrefix="recap-race-time"
                  totalSeconds={raceSeconds}
                  onChange={(secs) => setRaceSeconds(Math.max(360, secs))}
                  labels={{ hours: "Jam", minutes: "Menit", seconds: "Detik" }}
                />
              </div>

              {surface === "trail" ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="recap-elev-gain"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Perkiraan Total Tanjakan (meter, opsional)
                  </label>
                  <input
                    id="recap-elev-gain"
                    type="number"
                    min={0}
                    max={15000}
                    step={50}
                    value={elevationGainM}
                    onChange={(e) => setElevationGainM(Number(e.target.value))}
                    className="min-h-[44px] w-full [appearance:textfield] rounded-xl border border-border bg-surface-2 px-3 py-2 font-mono text-sm font-bold text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </div>
              ) : null}
            </>
          ) : null}

          <Textarea
            id="recap-race-notes"
            label="Catatan Refleksi Singkat (opsional)"
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: cuaca cerah, pace terkontrol sampai km 15"
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setRaceSheetOpen(false);
                setEditingRace(null);
              }}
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
              {savingRace
                ? "Menyimpan..."
                : editingRace
                  ? "Simpan Perubahan"
                  : "Simpan ke Rekap Lomba"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Sheet 2: Tag Synced Watch Run as Race */}
      <Sheet
        open={tagOpen}
        onOpenChange={setTagOpen}
        title="Tandai Lari Jam Tangan sebagai Lomba"
      >
        <div className="space-y-4 font-sans">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              Pilih Riwayat Lari dari Jam Tangan
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Punya lari lomba yang sudah tersinkron dari Garmin atau Intervals
              tetapi belum masuk Rekap Lomba? Beri nama event lalu tandai di
              bawah ini.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="tag-race-name"
                className="block text-xs font-semibold text-foreground"
              >
                Nama Lomba (opsional)
              </label>
              <input
                id="tag-race-name"
                type="text"
                maxLength={120}
                value={tagCustomName}
                onChange={(e) => setTagCustomName(e.target.value)}
                placeholder="Mis. Jogja Half Marathon"
                className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
              />
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-semibold text-foreground">
                Medan Lomba
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "road" as const, label: "Road" },
                    { id: "trail" as const, label: "Trail" },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={tagSurface === s.id}
                    onClick={() => setTagSurface(s.id)}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      tagSurface === s.id
                        ? "border-primary bg-primary text-on-primary"
                        : "border-border bg-surface-2 text-foreground hover:bg-surface-3"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              placeholder="Cari tanggal (mis. 2026-06) atau jarak (mis. 21,1)..."
              aria-label="Cari riwayat aktivitas jam tangan"
              className="min-h-[44px] w-full rounded-xl border border-border bg-surface-2 py-2 pr-3 pl-9 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            />
          </div>

          <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {filteredCandidates.map((cand) => (
              <li
                key={cand.activityId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-2 p-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StickerChip variant="volt" size="sm">
                      {cand.distanceLabel}
                    </StickerChip>
                    <span className="font-mono font-bold text-foreground tabular-nums">
                      {cand.durationLabel}
                    </span>
                    <span className="font-mono text-muted tabular-nums">
                      ({cand.paceLabel})
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-muted tabular-nums">
                    {formatDateMediumId(cand.dateIso)} ·{" "}
                    {cand.distanceKm.toFixed(1).replace(".", ",")} km
                    {cand.avgHr ? ` · ${cand.avgHr} bpm` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busyActionId === cand.activityId}
                  onClick={() => handleTagWatchRun(cand)}
                  className="min-h-[44px] shrink-0"
                >
                  {busyActionId === cand.activityId
                    ? "Menyimpan..."
                    : "Tandai Lomba"}
                </Button>
              </li>
            ))}
            {filteredCandidates.length === 0 ? (
              <li className="rounded-xl border border-border bg-surface-2 p-4 text-center text-xs text-muted">
                Tidak ada aktivitas lari ≥ 3 km yang cocok dengan pencarian.
              </li>
            ) : null}
          </ul>
        </div>
      </Sheet>

      <ShareRaceCardSheet
        key={sharingRace?.activityId ?? "none"}
        open={Boolean(sharingRace)}
        onOpenChange={(open) => {
          if (!open) setSharingRace(null);
        }}
        race={sharingRace}
      />
    </div>
  );
}
