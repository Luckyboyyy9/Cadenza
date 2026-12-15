"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import { CalloutNote } from "@/components/ui/callout-note";
import { ChoicePill } from "@/components/ui/choice-pill";
import { HeroSpotlight } from "@/components/ui/hero-spotlight";
import { MetricRowList } from "@/components/ui/metric-row-list";
import { Sheet } from "@/components/ui/sheet";
import { CardSkeleton, ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { StatBlock } from "@/components/ui/stat-block";
import { StickerChip } from "@/components/ui/sticker-chip";
import { TelemetrySection } from "@/components/ui/telemetry-section";
import { Textarea } from "@/components/ui/textarea";
import { Toaster, toast } from "@/components/ui/toast";

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

function getThemeSnapshot(): "light" | "dark" {
  const attr = document.documentElement.getAttribute("data-theme");
  return attr === "dark" ? "dark" : "light";
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

export default function StyleguidePage() {
  const theme = React.useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const [isSheetOpen, setSheetOpen] = React.useState(false);

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", newTheme);
    localStorage.setItem("theme", newTheme);
  };

  return (
    <main className="min-h-screen pb-32">
      <Toaster />

      <div className="mx-auto max-w-xl space-y-10 px-4 py-6">
        <header className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-display text-2xl font-bold">Styleguide</h1>
              <span className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
                <span className="h-1.5 w-[3px] rounded-full bg-secondary" />
                <span className="h-3.5 w-[3px] rounded-full bg-volt" />
                <span className="h-2.5 w-[3px] rounded-full bg-secondary" />
              </span>
            </div>
            <p className="mt-1 font-mono text-xs text-muted">
              Fajar Telemetri · Aksen Langit &amp; Samudra
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            className="shrink-0 gap-1.5 whitespace-nowrap"
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Mode {theme === "light" ? "Gelap" : "Terang"}</span>
          </Button>
        </header>

        <section className="space-y-3">
          <h2 className="border-b border-border pb-2 font-sans text-sm font-bold text-foreground">
            Hirarki Permukaan (Fajar Telemetri L0–L3)
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-border bg-background p-4">
              <span className="font-mono text-xs text-muted">L0 · Canvas</span>
              <p className="mt-1 text-sm font-semibold">Background</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4">
              <span className="font-mono text-xs text-muted">L1 · Card</span>
              <p className="mt-1 text-sm font-semibold">Surface</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface-2 p-4">
              <span className="font-mono text-xs text-muted">L2 · Input</span>
              <p className="mt-1 text-sm font-semibold">Surface-2</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface-3 p-4">
              <span className="font-mono text-xs text-muted">L3 · Active</span>
              <p className="mt-1 text-sm font-semibold">Surface-3</p>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-border pb-2 font-sans text-sm font-bold text-foreground">
            Tipografi (Uji 360px)
          </h2>
          <BentoCard className="max-w-[360px] space-y-3">
            <p className="font-mono text-xs text-muted">
              Batas kontainer 360px:
            </p>
            <h1 className="font-display text-4xl font-bold tabular-nums">
              5,00
            </h1>
            <h2 className="font-display text-2xl font-bold">Lari Santai 5K</h2>
            <h2 className="font-display text-2xl font-bold">
              Pengembangan Mobilitas &amp; Fleksibilitas
            </h2>
            <p className="font-sans text-base leading-relaxed">
              Teks antarmuka memakai Plus Jakarta Sans agar nyaman dibaca di
              layar ponsel pada cahaya pagi maupun malam.
            </p>
            <p className="font-mono text-sm text-muted tabular-nums">
              5:05–5:15 /km · 48:00 · Skala Usaha 7/10
            </p>
          </BentoCard>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-border pb-2 font-sans text-sm font-bold text-foreground">
            Zona Latihan &amp; Chip
          </h2>
          <div className="flex flex-wrap gap-2">
            <StickerChip variant="volt">Build</StickerChip>
            <StickerChip variant="easy">Easy</StickerChip>
            <StickerChip variant="steady">Steady</StickerChip>
            <StickerChip variant="tempo">Tempo</StickerChip>
            <StickerChip variant="hard">Hard</StickerChip>
            <StickerChip variant="strength">Strength</StickerChip>
            <StickerChip variant="mobility">Mobility</StickerChip>
            <StickerChip variant="rest">Rest</StickerChip>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-border pb-2 font-sans text-sm font-bold text-foreground">
            Tombol &amp; Interaksi (Radius 12px)
          </h2>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary">Mulai Latihan</Button>
            <Button variant="secondary">Ubah Rencana</Button>
            <Button variant="danger">Akhiri</Button>
            <Button
              variant="ghost"
              onClick={() => toast("Latihan berhasil disimpan!")}
            >
              Test Toast
            </Button>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-border pb-2 font-sans text-sm font-bold text-foreground">
            Komponen Info
          </h2>
          <BentoCard
            variant="accent"
            className="flex items-center justify-between gap-4"
          >
            <StatBlock label="Jarak" value="5,2" unit="km" />
            <StatBlock label="Durasi" value="32:15" />
          </BentoCard>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-border pb-2 font-sans text-sm font-bold text-foreground">
            Sheet (Bottom Sheet)
          </h2>
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>
            Buka Sheet
          </Button>
          <Sheet
            open={isSheetOpen}
            onOpenChange={setSheetOpen}
            title="Pengaturan Latihan"
          >
            <div className="space-y-4">
              <h3 className="font-display text-xl font-bold">Pengaturan</h3>
              <p className="text-sm text-muted">
                Konten di dalam bottom sheet yang bisa di-swipe ke bawah atau
                ditutup dengan tombol Escape.
              </p>
              <Button
                variant="primary"
                className="w-full"
                onClick={() => setSheetOpen(false)}
              >
                Tutup
              </Button>
            </div>
          </Sheet>
        </section>

        <TelemetrySection
          title="Komponen Reusable Editorial"
          className="space-y-4"
        >
          <HeroSpotlight padding="compact" className="space-y-3">
            <p className="text-sm font-bold text-foreground">
              HeroSpotlight &amp; CalloutNote
            </p>
            <CalloutNote tone="accent" title="Catatan Pelatih">
              Gunakan komponen reusable agar hierarki warna dan jarak konsisten
              di setiap halaman Cadenza.
            </CalloutNote>
            <div className="flex flex-wrap gap-2">
              <ChoicePill active onClick={() => undefined}>
                Semua Sesi
              </ChoicePill>
              <ChoicePill active={false} onClick={() => undefined}>
                Lari Santai
              </ChoicePill>
            </div>
            <MetricRowList
              rows={[
                {
                  id: "z2",
                  label: "Zona 2 · Santai",
                  value: "155–171 denyut/menit",
                },
                { id: "vol", label: "Target Mingguan", value: "32 km" },
              ]}
            />
            <Textarea
              label="Catatan Latihan"
              placeholder="Tulis refleksi singkat setelah lari..."
              rows={2}
            />
          </HeroSpotlight>
        </TelemetrySection>

        <section className="space-y-4">
          <h2 className="border-b border-border pb-2 font-sans text-sm font-bold text-foreground">
            Skeleton Loading (Gaya Shimmer)
          </h2>
          <div className="space-y-3">
            <Skeleton className="h-5 w-48" />
            <CardSkeleton lines={3} />
            <ListSkeleton rows={2} />
          </div>
        </section>
      </div>
    </main>
  );
}
