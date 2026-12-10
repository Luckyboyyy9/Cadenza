"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, ChevronRight, Upload } from "lucide-react";
import { ActivityImportSheet } from "@/components/integrations/activity-import-sheet";
import { Sheet } from "@/components/ui/sheet";

interface QuickActionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickActionSheet({
  open,
  onOpenChange,
}: QuickActionSheetProps) {
  const router = useRouter();
  const [importOpen, setImportOpen] = React.useState(false);

  const handleManualLog = () => {
    onOpenChange(false);
    router.push("/today?shortcut=log");
  };

  const handleOpenImport = () => {
    onOpenChange(false);
    setImportOpen(true);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange} title="Aksi Cepat Lari">
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-foreground">
              Catat atau Impor Lari
            </h2>
            <p className="text-xs leading-relaxed text-muted">
              Pilih cara tercepat untuk memasukkan hasil latihanmu hari ini.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleManualLog}
              className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-surface-2 px-4 py-3 text-left transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
                  <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Catat Lari Manual Hari Ini
                  </p>
                  <p className="text-xs text-muted">
                    Isi jarak, durasi, Skala Usaha, dan perasaan sesi hari ini.
                  </p>
                </div>
              </div>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={handleOpenImport}
              className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-surface-2 px-4 py-3 text-left transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-primary">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Impor File Jam Tangan (.fit / .gpx / .tcx)
                  </p>
                  <p className="text-xs text-muted">
                    Untuk Garmin, COROS, Polar, Suunto, atau Apple Watch.
                  </p>
                </div>
              </div>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </Sheet>

      <ActivityImportSheet open={importOpen} onOpenChange={setImportOpen} />
    </>
  );
}
