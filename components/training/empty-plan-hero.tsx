import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Compass,
  ShieldCheck,
  Sparkles,
  Watch,
} from "lucide-react";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { StickerChip } from "@/components/ui/sticker-chip";

interface EmptyPlanHeroProps {
  title: string;
  description: string;
  ctaLabel: string;
  syncedActivitiesCount?: number;
  syncedTotalKm?: number;
  watchConnected?: boolean;
}

const SAMPLE_WEEK = [
  { day: "Sen", label: "Rest", barClass: "bg-surface-3 h-4" },
  { day: "Sel", label: "Easy 6 km", barClass: "bg-zone-easy h-9" },
  { day: "Rab", label: "Tempo", barClass: "bg-zone-tempo h-12" },
  { day: "Kam", label: "Strength", barClass: "bg-zone-strength h-7" },
  { day: "Jum", label: "Easy 5 km", barClass: "bg-zone-easy h-8" },
  { day: "Sab", label: "Interval", barClass: "bg-zone-hard h-14" },
  { day: "Min", label: "Long 14 km", barClass: "bg-volt h-16" },
] as const;

export function EmptyPlanHero({
  title,
  description,
  ctaLabel,
  syncedActivitiesCount = 0,
  syncedTotalKm = 0,
  watchConnected = false,
}: EmptyPlanHeroProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <BentoCard
        variant="accent"
        className="flex flex-col justify-between gap-6 p-6 lg:col-span-7"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary shadow-xs">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </span>
            <StickerChip variant="volt">Program Lari Adaptif</StickerChip>
            {syncedActivitiesCount > 0 ? (
              <StickerChip variant="easy">
                {syncedActivitiesCount} Lari Tersinkron (
                {syncedTotalKm.toFixed(1).replace(".", ",")} km)
              </StickerChip>
            ) : watchConnected ? (
              <StickerChip variant="easy">Jam Terhubung</StickerChip>
            ) : null}
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-2xl leading-tight font-bold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h2>
            <p className="max-w-xl font-sans text-sm leading-relaxed text-muted">
              {description}
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <li className="rounded-xl border border-border bg-surface-2 p-3">
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
              <p className="mt-2 font-sans text-xs font-bold text-foreground">
                Target Pace Presisi
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                Dihitung dari catatan larimu &amp; kondisi cuaca tropis.
              </p>
            </li>
            <li className="rounded-xl border border-border bg-surface-2 p-3">
              <Watch className="h-4 w-4 text-secondary" aria-hidden="true" />
              <p className="mt-2 font-sans text-xs font-bold text-foreground">
                Sync Smartwatch Gratis
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                Garmin, COROS, Polar via Intervals.icu &amp; .FIT.
              </p>
            </li>
            <li className="rounded-xl border border-border bg-surface-2 p-3">
              <ShieldCheck
                className="h-4 w-4 text-zone-easy-strong dark:text-zone-easy"
                aria-hidden="true"
              />
              <p className="mt-2 font-sans text-xs font-bold text-foreground">
                12 Aturan Keselamatan
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                Batas lonjakan volume &amp; adaptasi otomatis.
              </p>
            </li>
          </ul>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href="/onboarding" className="w-full sm:w-auto">
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full gap-2 sm:w-auto"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          {syncedActivitiesCount > 0 ? (
            <Link href="/progress" className="w-full sm:w-auto">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full gap-2 sm:w-auto"
              >
                <Activity className="h-4 w-4" aria-hidden="true" />
                <span>Lihat Analisis ({syncedActivitiesCount} Lari)</span>
              </Button>
            </Link>
          ) : (
            <Link href="/profile" className="w-full sm:w-auto">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full gap-2 sm:w-auto"
              >
                <Watch className="h-4 w-4" aria-hidden="true" />
                <span>
                  {watchConnected ? "Kelola Koneksi Jam" : "Hubungkan Jam Dulu"}
                </span>
              </Button>
            </Link>
          )}
        </div>
      </BentoCard>

      {/* Right Desktop Preview: Sample Weekly Structure */}
      <BentoCard className="flex flex-col justify-between gap-4 p-6 lg:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
              Pratinjau Struktur Minggu
            </span>
            <Sparkles className="h-4 w-4 text-secondary" aria-hidden="true" />
          </div>
          <p className="font-sans text-sm font-semibold text-foreground">
            Contoh minggu fase Build (38 km/minggu)
          </p>
          <p className="text-xs leading-relaxed text-muted">
            Jadwal menyesuaikan jumlah hari luang, level kebugaran, serta hari
            long run pilihanmu.
          </p>
        </div>

        <div className="grid grid-cols-7 items-end gap-2 rounded-2xl border border-border bg-surface-2 p-4">
          {SAMPLE_WEEK.map((item) => (
            <div
              key={item.day}
              className="flex flex-col items-center gap-2 text-center"
            >
              <div className="flex h-20 w-full items-end justify-center">
                <div
                  className={`w-full max-w-[24px] rounded-md ${item.barClass}`}
                  title={item.label}
                />
              </div>
              <span className="font-mono text-[10px] font-semibold text-muted">
                {item.day}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <StickerChip variant="easy" className="px-2 py-0.5 text-[10px]">
            Easy
          </StickerChip>
          <StickerChip variant="tempo" className="px-2 py-0.5 text-[10px]">
            Tempo
          </StickerChip>
          <StickerChip variant="hard" className="px-2 py-0.5 text-[10px]">
            Interval
          </StickerChip>
          <StickerChip variant="strength" className="px-2 py-0.5 text-[10px]">
            Strength
          </StickerChip>
        </div>
      </BentoCard>
    </div>
  );
}
