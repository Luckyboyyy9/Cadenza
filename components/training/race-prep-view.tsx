"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Info,
  Mountain,
  Route,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { formatIsoDateShortId, PHASE_LABELS } from "@/lib/i18n/training-ui";
import type { RacePrepEntry } from "@/lib/training/race-prep";
import { RaceDayPlannerCard } from "@/components/training/race-day-planner-card";
import { Button } from "@/components/ui/button";
import { ChoicePill } from "@/components/ui/choice-pill";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { StickerChip } from "@/components/ui/sticker-chip";
import { Toaster, toast } from "@/components/ui/toast";

interface RacePrepViewProps {
  goalId: string | null;
  races: RacePrepEntry[];
}

export function RacePrepView({ goalId, races }: RacePrepViewProps) {
  const router = useRouter();
  const [selectedKey, setSelectedKey] = React.useState<string>(
    races[0]?.raceKey ?? "",
  );
  const [localStateByRace, setLocalStateByRace] = React.useState<
    Record<string, Record<string, boolean>>
  >({});
  const [savingItemKey, setSavingItemKey] = React.useState<string | null>(null);

  const activeRace = React.useMemo(
    () => races.find((r) => r.raceKey === selectedKey) ?? races[0] ?? null,
    [races, selectedKey],
  );

  if (!activeRace) {
    return (
      <div className="space-y-6 pb-8">
        <HeroSpotlight variant="accent" className="space-y-3">
          <StickerChip variant="outline" size="sm">
            Persiapan Lomba
          </StickerChip>
          <h2 className="font-display text-2xl font-extrabold text-foreground">
            Belum ada target lomba aktif
          </h2>
          <p className="max-w-2xl font-sans text-sm leading-relaxed text-muted">
            Buat rencana latihan terlebih dahulu untuk memantau hitung mundur
            lomba, jadwal pengurangan beban, dan panduan perlengkapan/nutrisi.
          </p>
          <div className="pt-2">
            <Link href="/onboarding">
              <Button variant="primary">Buat Rencana Latihan</Button>
            </Link>
          </div>
        </HeroSpotlight>
      </div>
    );
  }

  const overrides = localStateByRace[activeRace.raceKey] ?? {};
  const checklistItems = activeRace.checklist.map((item) => ({
    ...item,
    completed:
      overrides[item.itemKey] !== undefined
        ? overrides[item.itemKey]!
        : item.completed,
  }));
  const completedCount = checklistItems.filter((i) => i.completed).length;

  const toggleChecklistItem = async (
    itemKey: string,
    nextCompleted: boolean,
  ) => {
    const raceKey = activeRace.raceKey;
    setSavingItemKey(itemKey);
    setLocalStateByRace((prev) => ({
      ...prev,
      [raceKey]: {
        ...(prev[raceKey] ?? {}),
        [itemKey]: nextCompleted,
      },
    }));

    try {
      const res = await fetch("/api/plan/race-prep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raceKey,
          goalId,
          itemKey,
          completed: nextCompleted,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setLocalStateByRace((prev) => ({
          ...prev,
          [raceKey]: {
            ...(prev[raceKey] ?? {}),
            [itemKey]: !nextCompleted,
          },
        }));
        toast.error(json.error ?? "Gagal menyimpan checklist persiapan.");
        return;
      }
      router.refresh();
    } catch {
      setLocalStateByRace((prev) => ({
        ...prev,
        [raceKey]: {
          ...(prev[raceKey] ?? {}),
          [itemKey]: !nextCompleted,
        },
      }));
      toast.error("Koneksi bermasalah saat menyimpan checklist.");
    } finally {
      setSavingItemKey(null);
    }
  };

  const estimatedRaceDurationS =
    activeRace.targetTimeS ??
    Math.round(
      (activeRace.distanceM / 1000) *
        (activeRace.surface === "trail" ? 510 : 390),
    );

  return (
    <div className="space-y-8 pb-10">
      <Toaster />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/plan"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 font-sans text-xs font-semibold text-foreground transition-colors hover:bg-surface-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Kembali ke Rencana</span>
        </Link>

        {races.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {races.map((r) => (
              <ChoicePill
                key={r.raceKey}
                active={r.raceKey === activeRace.raceKey}
                tone="accent"
                onClick={() => setSelectedKey(r.raceKey)}
              >
                <span>
                  {r.priorityLabel} · {r.eventName}
                </span>
              </ChoicePill>
            ))}
          </div>
        )}
      </div>

      {/* Countdown Hero */}
      <HeroSpotlight variant="accent" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <StickerChip variant="volt" size="sm">
            <Trophy className="h-3 w-3" aria-hidden="true" />
            {activeRace.priorityLabel}
          </StickerChip>
          <StickerChip variant="outline" size="sm">
            {activeRace.surface === "trail" ? (
              <Mountain className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Route className="h-3 w-3" aria-hidden="true" />
            )}
            {activeRace.surface === "trail"
              ? "Trail (Lintas Alam)"
              : "Road (Jalan Raya)"}{" "}
            · {activeRace.distanceLabel}
          </StickerChip>
          {activeRace.currentPhase && (
            <StickerChip variant="default" size="sm">
              {PHASE_LABELS[activeRace.currentPhase]}
            </StickerChip>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-extrabold text-foreground sm:text-3xl">
              {activeRace.eventName}
            </h2>
            <p className="flex flex-wrap items-center gap-2 font-sans text-xs text-muted">
              <Calendar
                className="h-3.5 w-3.5 text-accent"
                aria-hidden="true"
              />
              {activeRace.raceDate
                ? formatIsoDateShortId(activeRace.raceDate)
                : "Tanggal lomba belum ditetapkan"}
              {activeRace.elevationGainM
                ? ` · +${activeRace.elevationGainM.toLocaleString("id-ID")} m Total Tanjakan`
                : ""}
              {activeRace.maxAltitudeM
                ? ` · Ketinggian maks ${activeRace.maxAltitudeM.toLocaleString("id-ID")} mdpl`
                : ""}
            </p>
          </div>

          <div className="text-left sm:text-right">
            {activeRace.dateStatus === "future" &&
            activeRace.daysRemaining !== null ? (
              <div>
                <p className="font-display text-4xl font-extrabold text-accent tabular-nums sm:text-5xl">
                  H-{activeRace.daysRemaining}
                </p>
                <p className="font-sans text-xs text-muted">
                  {activeRace.daysRemaining} hari menuju garis start
                </p>
              </div>
            ) : activeRace.dateStatus === "today" ? (
              <div>
                <p className="font-display text-3xl font-extrabold text-zone-easy">
                  Hari Lomba Tiba
                </p>
                <p className="font-sans text-xs text-muted">
                  Percayai ritme target dan hidrasi Anda.
                </p>
              </div>
            ) : activeRace.dateStatus === "past" ? (
              <div className="space-y-2">
                <p className="font-sans text-xs font-semibold text-muted">
                  Tanggal lomba sudah berlalu (
                  {Math.abs(activeRace.daysRemaining ?? 0)} hari lalu)
                </p>
                <Link href="/progress/races">
                  <Button variant="primary" size="sm" className="gap-1.5">
                    <span>Buka Rekap Lomba</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            ) : (
              <Link href="/plan">
                <Button variant="secondary" size="sm">
                  Tetapkan Tanggal di Edit Target
                </Button>
              </Link>
            )}
          </div>
        </div>
      </HeroSpotlight>

      {/* Catalog Freshness Notice */}
      <div
        className={`flex items-start gap-2.5 rounded-xl border p-3.5 font-sans text-xs ${
          activeRace.catalogFreshness.isStaleOrCustom
            ? "border-warning/40 bg-warning/10 text-foreground"
            : "border-border bg-surface-2 text-muted"
        }`}
      >
        <Info
          className={`mt-0.5 h-4 w-4 shrink-0 ${
            activeRace.catalogFreshness.isStaleOrCustom
              ? "text-warning"
              : "text-accent"
          }`}
          aria-hidden="true"
        />
        <span>{activeRace.catalogFreshness.notice}</span>
      </div>

      {/* Descriptive Readiness & Taper Summary */}
      <section
        aria-label="Kesiapan latihan dan pengurangan beban"
        className="grid grid-cols-1 gap-6 border-t border-border pt-6 md:grid-cols-2"
      >
        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-foreground">
              Ringkasan Kesiapan Latihan
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-4 border-y border-border py-3">
            <div>
              <p className="font-sans text-xs text-muted">Kepatuhan Jadwal</p>
              <p className="mt-0.5 font-display text-2xl font-extrabold text-foreground tabular-nums">
                {activeRace.readinessSummary.adherencePct}%
              </p>
              <p className="font-sans text-[11px] text-muted">
                {activeRace.readinessSummary.completedRuns} dari{" "}
                {activeRace.readinessSummary.elapsedRuns} sesi lari
              </p>
            </div>
            <div>
              <p className="font-sans text-xs text-muted">
                Cakupan Jarak Terjauh
              </p>
              <p className="mt-0.5 font-display text-2xl font-extrabold text-accent tabular-nums">
                {activeRace.readinessSummary.longestVerifiedKm !== null
                  ? `${activeRace.readinessSummary.longestVerifiedKm.toFixed(1).replace(".", ",")} km`
                  : "—"}
              </p>
              <p className="font-sans text-[11px] text-muted">
                {activeRace.readinessSummary.distanceCoveragePct !== null
                  ? `${activeRace.readinessSummary.distanceCoveragePct}% dari jarak lomba`
                  : "Data lari terpanjang belum tercatat"}
              </p>
            </div>
          </div>
          <p className="font-sans text-xs leading-relaxed text-muted">
            {activeRace.readinessSummary.narrative}
          </p>
          {activeRace.readinessSummary.missingDataNotes.map((note) => (
            <p
              key={note}
              className="rounded-lg bg-surface-2 px-3 py-2 font-sans text-xs text-muted"
            >
              {note}
            </p>
          ))}
        </div>

        <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <h3 className="font-display text-base font-bold text-foreground">
            Jadwal Pengurangan Beban Menjelang Lomba
          </h3>
          {activeRace.taperSummary.hasTaper ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4 border-y border-border py-3">
                <div>
                  <p className="font-sans text-xs text-muted">Durasi Taper</p>
                  <p className="mt-0.5 font-display text-2xl font-extrabold text-foreground tabular-nums">
                    {activeRace.taperSummary.taperWeeksCount} minggu
                  </p>
                  <p className="font-sans text-[11px] text-muted">
                    Mulai Minggu ke-
                    {activeRace.taperSummary.taperStartWeekIndex}
                  </p>
                </div>
                <div>
                  <p className="font-sans text-xs text-muted">
                    Penurunan Volume
                  </p>
                  <p className="mt-0.5 font-display text-2xl font-extrabold text-zone-easy tabular-nums">
                    {activeRace.taperSummary.reductionPct !== null
                      ? `-${activeRace.taperSummary.reductionPct}%`
                      : "Bertahap"}
                  </p>
                  <p className="font-sans text-[11px] text-muted">
                    {activeRace.taperSummary.peakTargetKm &&
                    activeRace.taperSummary.finalWeekTargetKm
                      ? `${activeRace.taperSummary.peakTargetKm} km ke ${activeRace.taperSummary.finalWeekTargetKm} km`
                      : "Menjaga kesegaran kaki"}
                  </p>
                </div>
              </div>
              <p className="font-sans text-xs leading-relaxed text-muted">
                Volume diturunkan bertahap sambil mempertahankan sedikit
                sentuhan ritme agar kaki terasa segar tanpa kehilangan
                kelincahan di hari lomba.
              </p>
            </div>
          ) : (
            <p className="font-sans text-xs leading-relaxed text-muted">
              {activeRace.role === "secondary"
                ? "Lomba sisipan memakai Pengurangan Beban Singkat sesuai jarak aman (tidak mengurangi seluruh fase blok utama)."
                : "Jadwal pengurangan beban otomatis aktif pada minggu-minggu akhir menuju tanggal lomba utama."}
            </p>
          )}
        </div>
      </section>

      {/* Persisted Interactive Race Preparation Checklist */}
      <section
        aria-label="Checklist persiapan hari lomba"
        className="space-y-4 border-t border-border pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <div>
              <h3 className="font-display text-base font-bold text-foreground">
                Checklist Persiapan &amp; Perlengkapan
              </h3>
              <p className="font-sans text-xs text-muted">
                Tersimpan terpisah dari sesi latihan (tidak memengaruhi progres
                atau catatan lari).
              </p>
            </div>
          </div>
          <span className="font-sans text-xs font-bold text-accent tabular-nums">
            {completedCount} / {checklistItems.length} selesai
          </span>
        </div>

        <div className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {checklistItems.map((item) => {
            const busy = savingItemKey === item.itemKey;
            return (
              <button
                key={item.itemKey}
                type="button"
                role="checkbox"
                aria-checked={item.completed}
                disabled={busy}
                onClick={() =>
                  toggleChecklistItem(item.itemKey, !item.completed)
                }
                className="flex min-h-[52px] w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-60"
              >
                {item.completed ? (
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-zone-easy"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="mt-0.5 h-5 w-5 shrink-0 text-muted"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="inline-block rounded-md bg-surface-3 px-2 py-0.5 font-sans text-[10px] font-bold text-accent">
                    {item.dayWindow}
                  </span>
                  <p
                    className={`font-sans text-sm ${
                      item.completed
                        ? "text-muted line-through"
                        : "text-foreground"
                    }`}
                  >
                    {item.task}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Reused FR-51 & FR-52 Segment Strategy, Hydration, Nutrition, and Altitude Guide */}
      <RaceDayPlannerCard
        distanceM={activeRace.distanceM}
        plannedDurationS={estimatedRaceDurationS}
        surface={activeRace.surface}
        elevationGainM={activeRace.elevationGainM}
        maxAltitudeM={activeRace.maxAltitudeM}
        targetTimeS={activeRace.targetTimeS}
        isHardRace={activeRace.priorityLabel !== "Lomba Santai"}
      />
    </div>
  );
}
