"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  Upload,
} from "lucide-react";
import { INTEGRATIONS_UI_COPY } from "@/lib/i18n/integrations";
import {
  formatDurationMinutesId,
  formatMetersAsKmId,
} from "@/lib/i18n/training-ui";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";

interface ImportedResultItem {
  filename: string;
  activityId: string;
  distanceM: number;
  movingTimeS: number;
  avgHr: number | null;
  trimp: number | null;
  aerobicDecouplingPct: number | null;
  matchedSessionId: string | null;
  matchedSessionTitle: string | null;
}

interface ActivityImportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ActivityImportSheet({
  open,
  onOpenChange,
}: ActivityImportSheetProps) {
  const router = useRouter();
  const copy = INTEGRATIONS_UI_COPY.importCard;
  const inputRef = React.useRef<HTMLInputElement>(null);

  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [isUploading, setIsUploading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState("");
  const [results, setResults] = React.useState<ImportedResultItem[]>([]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage("");
    setResults([]);
    const list = event.target.files ? Array.from(event.target.files) : [];
    setSelectedFiles(list);
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedFiles.length === 0 || isUploading) return;

    setErrorMessage("");
    setResults([]);
    setIsUploading(true);

    try {
      const formData = new FormData();
      for (const file of selectedFiles) {
        formData.append("files", file);
      }

      const res = await fetch("/api/activities/import", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        imported?: ImportedResultItem[];
        errors?: Array<{ filename: string; error: string }>;
      };

      if (!res.ok) {
        setErrorMessage(data.error ?? "Gagal memproses file aktivitas.");
        return;
      }

      const importedList = data.imported ?? [];
      setResults(importedList);
      setSelectedFiles([]);
      if (inputRef.current) {
        inputRef.current.value = "";
      }

      const matchedCount = importedList.filter(
        (item) => item.matchedSessionId,
      ).length;
      toast.success(
        `${importedList.length} aktivitas diimpor (${matchedCount} cocok ke sesi).`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Terjadi kendala jaringan saat mengunggah file.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={copy.sheetTitle}>
      <form onSubmit={handleUpload} className="space-y-4">
        <div>
          <h3 className="font-display text-lg font-bold text-foreground">
            {copy.sheetTitle}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {copy.sheetHint}
          </p>
        </div>

        <label className="flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-strong/30 bg-surface-2 p-4 text-center transition-colors hover:border-primary hover:bg-surface-3">
          <Upload className="h-6 w-6 text-secondary" aria-hidden="true" />
          <span className="font-sans text-sm font-semibold text-foreground">
            {selectedFiles.length > 0
              ? `${selectedFiles.length} file dipilih`
              : "Ketuk untuk pilih .fit, .gpx, atau .tcx"}
          </span>
          {selectedFiles.length > 0 ? (
            <span className="max-w-full truncate font-mono text-xs text-muted">
              {selectedFiles.map((f) => f.name).join(", ")}
            </span>
          ) : (
            <span className="font-mono text-[11px] text-muted">
              Garmin · COROS · Polar · Suunto · Apple Watch
            </span>
          )}
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".fit,.gpx,.tcx"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger/35 bg-surface-2 p-3 text-xs text-foreground"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-danger"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {results.length > 0 ? (
          <ul className="space-y-2">
            {results.map((item) => (
              <li
                key={item.activityId}
                className="rounded-xl border border-border bg-surface-2 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-mono font-bold text-foreground">
                  <span className="truncate">{item.filename}</span>
                  <span className="shrink-0 tabular-nums">
                    {formatMetersAsKmId(item.distanceM)} ·{" "}
                    {formatDurationMinutesId(item.movingTimeS)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-3 font-mono text-[11px] text-muted tabular-nums">
                  {item.avgHr ? <span>Heart Rate {item.avgHr} bpm</span> : null}
                  {item.trimp !== null ? (
                    <span>Beban Lari {item.trimp}</span>
                  ) : null}
                  {item.aerobicDecouplingPct !== null ? (
                    <span>Stabilitas Jantung {item.aerobicDecouplingPct}%</span>
                  ) : null}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-zone-easy-strong dark:text-zone-easy">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {item.matchedSessionTitle
                        ? copy.matchedLabel(item.matchedSessionTitle)
                        : copy.unmatchedLabel}
                    </span>
                  </p>
                  {item.matchedSessionId ? (
                    <Link
                      href={`/plan/${item.matchedSessionId}`}
                      onClick={() => onOpenChange(false)}
                      className="inline-flex min-h-[44px] items-center rounded-lg bg-surface px-2.5 py-1 font-sans text-[11px] font-bold text-secondary hover:underline"
                    >
                      Lihat Sesi
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {results.length > 0 && selectedFiles.length === 0 ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => onOpenChange(false)}
            className="w-full"
          >
            Selesai &amp; Tutup
          </Button>
        ) : (
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={selectedFiles.length === 0 || isUploading}
            className="w-full gap-2"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{copy.uploading}</span>
              </>
            ) : (
              <>
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>{copy.submitBtn}</span>
              </>
            )}
          </Button>
        )}
      </form>
    </Sheet>
  );
}
