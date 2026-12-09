"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { BentoCard } from "@/components/ui/bento-card";
import { StickerChip } from "@/components/ui/sticker-chip";
import { StatBlock } from "@/components/ui/stat-block";
import { BottomNav } from "@/components/ui/bottom-nav";
import { Sheet } from "@/components/ui/sheet";
import { Toaster, toast } from "@/components/ui/toast";

export default function StyleguidePage() {
  const [theme, setTheme] = React.useState<"light" | "dark">("light");
  const [isSheetOpen, setSheetOpen] = React.useState(false);

  React.useEffect(() => {
    // Read current theme on mount
    const currentTheme = document.documentElement.getAttribute("data-theme") as
      "light" | "dark";
    if (currentTheme) {
      // Use queueMicrotask to defer the state update, avoiding synchronous setState during effect
      queueMicrotask(() => {
        setTheme(currentTheme);
      });
    }
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    document.documentElement.setAttribute("data-theme", newTheme);
    localStorage.setItem("theme", newTheme);
  };

  return (
    <main className="min-h-screen pb-32">
      <Toaster />

      <div className="mx-auto max-w-xl space-y-12 p-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold">Styleguide</h1>
            <p className="mt-1 text-sm text-muted">Komponen Dasar & Token</p>
          </div>
          <Button variant="ghost" size="sm" onClick={toggleTheme}>
            Mode {theme === "light" ? "Gelap" : "Terang"}
          </Button>
        </header>

        <section className="space-y-4">
          <h2 className="border-b border-muted/20 pb-2 font-sans text-lg font-bold">
            Tipografi (360px Test)
          </h2>
          <div className="max-w-[360px] space-y-4 border border-dashed border-danger/50 p-2">
            <p className="mb-2 text-xs text-muted">Batas kontainer 360px:</p>
            <h1 className="font-display text-4xl font-bold">5,00</h1>
            <h2 className="font-display text-2xl font-bold">Lari Santai 5K</h2>
            <h2 className="font-display text-2xl font-bold">
              Pengembangan Mobilitas & Fleksibilitas
            </h2>
            <p className="font-sans text-base">
              Ini adalah teks body dengan Plus Jakarta Sans. Mudah dibaca,
              ramah, dan cocok untuk layar kecil.
            </p>
            <p className="font-mono text-sm text-muted">JETBRAINS MONO 12345</p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-muted/20 pb-2 font-sans text-lg font-bold">
            Warna & Zona
          </h2>
          <div className="flex flex-wrap gap-2">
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
          <h2 className="border-b border-muted/20 pb-2 font-sans text-lg font-bold">
            Button & Interaksi
          </h2>
          <div className="flex flex-wrap gap-4">
            <Button variant="primary">Mulai Latihan</Button>
            <Button variant="secondary">Ubah Rencana</Button>
            <Button variant="danger">Akhiri</Button>
            <Button
              variant="secondary"
              onClick={() => toast("Latihan berhasil disimpan!")}
            >
              Test Toast
            </Button>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-muted/20 pb-2 font-sans text-lg font-bold">
            Komponen Info
          </h2>
          <BentoCard className="flex items-center justify-between">
            <StatBlock label="Jarak" value="5,2" unit="km" />
            <StatBlock label="Durasi" value="32:15" />
          </BentoCard>
        </section>

        <section className="space-y-4">
          <h2 className="border-b border-muted/20 pb-2 font-sans text-lg font-bold">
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
              <p className="text-muted">
                Konten di dalam bottom sheet yang bisa di-swipe ke bawah untuk
                menutup.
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
      </div>

      <BottomNav activePath="/today" />
    </main>
  );
}
