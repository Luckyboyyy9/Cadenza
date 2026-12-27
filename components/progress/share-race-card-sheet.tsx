"use client";

import * as React from "react";
import { Download, Loader2, Share2, ShieldCheck } from "lucide-react";
import {
  buildShareableRaceCardModel,
  DEFAULT_RACE_CARD_PRIVACY,
  type RaceCardPrivacyOptions,
  type RaceCardThemeVariant,
} from "@/lib/training/race-card";
import type { RaceReportSummary } from "@/lib/training/progress-v5";
import {
  renderRaceCardToCanvas,
  renderRaceCardToPngBlob,
} from "@/lib/ui/race-card-canvas";
import { Button } from "@/components/ui/button";
import { CalloutNote } from "@/components/ui/callout-note";
import { ChoicePill } from "@/components/ui/choice-pill";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";

interface ShareRaceCardSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  race: RaceReportSummary | null;
}

const THEME_OPTIONS: Array<{
  id: RaceCardThemeVariant;
  label: string;
}> = [
  { id: "fajar_gelap", label: "Fajar Gelap" },
  { id: "fajar_terang", label: "Fajar Terang" },
  { id: "aksen_lintasan", label: "Aksen Lintasan" },
];

export function ShareRaceCardSheet({
  open,
  onOpenChange,
  race,
}: ShareRaceCardSheetProps) {
  const [options, setOptions] = React.useState<RaceCardPrivacyOptions>(
    DEFAULT_RACE_CARD_PRIVACY,
  );
  const [exporting, setExporting] = React.useState(false);
  const [canvasNode, setCanvasNode] = React.useState<HTMLCanvasElement | null>(
    null,
  );

  const model = React.useMemo(
    () => (race ? buildShareableRaceCardModel(race, options) : null),
    [race, options],
  );

  React.useEffect(() => {
    if (!open || !model || !canvasNode) return;
    let active = true;
    void renderRaceCardToCanvas(canvasNode, model).catch(() => {
      if (active) {
        toast.error("Gagal merender pratinjau kartu lomba.");
      }
    });
    return () => {
      active = false;
    };
  }, [open, model, canvasNode]);

  const handleDownloadPng = async () => {
    if (!model || exporting) return;
    setExporting(true);
    try {
      const blob = await renderRaceCardToPngBlob(model);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = model.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Kartu hasil lomba 9:16 siap diunduh.");
    } catch {
      toast.error("Gagal mengekspor gambar PNG.");
    } finally {
      setExporting(false);
    }
  };

  const handleWebShare = async () => {
    if (!model || exporting) return;
    setExporting(true);
    try {
      const blob = await renderRaceCardToPngBlob(model);
      const file = new File([blob], model.filename, { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (
        typeof nav.share === "function" &&
        (!nav.canShare || nav.canShare({ files: [file] }))
      ) {
        await nav.share({
          title: model.eventTitle,
          text: `${model.eventTitle} · ${model.finishTimeLabel}`,
          files: [file],
        });
        toast.success("Kartu dibagikan.");
        return;
      }
      // Clean fallback to local download when Web Share API file sharing is unsupported
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = model.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.info(
        "Perangkat ini belum mendukung berbagi berkas langsung; file PNG 9:16 sudah diunduh.",
      );
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      toast.error("Gagal membagikan kartu lomba.");
    } finally {
      setExporting(false);
    }
  };

  if (!race || !model) {
    return null;
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Kartu Bagikan Hasil Lomba (9:16)"
    >
      <div className="space-y-5">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
            Kartu Bagikan Hasil Lomba (9:16)
          </h2>
          <p className="text-xs leading-relaxed text-muted">
            Dirender lokal di browser Anda dalam format 1080 × 1920 piksel tanpa
            mengirim data ke layanan luar.
          </p>
        </div>
        {/* Privacy Guarantee Notice */}
        <CalloutNote tone="neutral" className="flex items-start gap-2 text-xs">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-zone-easy-strong dark:text-zone-easy"
            aria-hidden="true"
          />
          <span>
            <strong>Default privasi ketat:</strong> peta GPS, rute lari, data
            detak jantung mentah, waktu tidur, email akun, dan catatan pribadi
            tidak pernah dicantumkan di kartu.
          </span>
        </CalloutNote>

        {/* Preview + Controls */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-12">
          <div className="flex justify-center sm:col-span-6">
            <div className="w-full max-w-[240px] overflow-hidden rounded-2xl border border-border bg-surface-2 shadow-sm">
              <canvas
                ref={setCanvasNode}
                aria-label={`Pratinjau kartu 9:16 untuk ${model.eventTitle}`}
                className="block aspect-[9/16] h-auto w-full"
              />
            </div>
          </div>

          <div className="space-y-4 sm:col-span-6">
            <div className="space-y-2">
              <p className="text-xs font-bold text-foreground">
                Tema Visual Kartu
              </p>
              <div className="flex flex-wrap gap-2">
                {THEME_OPTIONS.map((theme) => (
                  <ChoicePill
                    key={theme.id}
                    active={options.themeVariant === theme.id}
                    size="sm"
                    onClick={() =>
                      setOptions((prev) => ({
                        ...prev,
                        themeVariant: theme.id,
                      }))
                    }
                  >
                    {theme.label}
                  </ChoicePill>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-foreground">
                Kontrol Privasi Kolom
              </p>
              <div className="space-y-2">
                {[
                  {
                    key: "showEventName" as const,
                    label: "Tampilkan nama event",
                    available: Boolean(race.raceName),
                  },
                  {
                    key: "showDate" as const,
                    label: "Tampilkan tanggal lomba",
                    available: Boolean(race.dateIso),
                  },
                  {
                    key: "showPace" as const,
                    label: "Tampilkan Average Pace",
                    available: Boolean(
                      race.paceLabel && race.paceLabel !== "—",
                    ),
                  },
                  {
                    key: "showPersonalBest" as const,
                    label: "Tampilkan lencana Rekor Pribadi",
                    available: race.isPersonalBest,
                  },
                  {
                    key: "showElevation" as const,
                    label: "Tampilkan Total Tanjakan",
                    available: race.elevationM !== null && race.elevationM > 0,
                  },
                ]
                  .filter((item) => item.available)
                  .map((item) => (
                    <label
                      key={item.key}
                      className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/60 px-3 py-2 text-xs text-foreground"
                    >
                      <span>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={options[item.key]}
                        onChange={(e) =>
                          setOptions((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-accent"
                      />
                    </label>
                  ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                type="button"
                variant="primary"
                disabled={exporting}
                onClick={() => void handleDownloadPng()}
                className="min-h-[44px] flex-1 gap-1.5"
              >
                {exporting ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Unduh PNG (9:16)</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={exporting}
                onClick={() => void handleWebShare()}
                className="min-h-[44px] gap-1.5"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>Bagikan</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
