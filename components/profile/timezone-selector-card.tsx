"use client";

import * as React from "react";
import { Globe2, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { BentoCard } from "@/components/ui/bento-card";
import { Button } from "@/components/ui/button";
import {
  CustomDropdown,
  type DropdownOption,
} from "@/components/ui/custom-dropdown";
import { toast } from "@/components/ui/toast";

const TIMEZONE_OPTIONS: DropdownOption[] = [
  {
    value: "Asia/Jakarta",
    label: "WIB · Asia/Jakarta",
    subtitle: "Sumatra, Jawa, Kalimantan Barat & Tengah",
  },
  {
    value: "Asia/Makassar",
    label: "WITA · Asia/Makassar",
    subtitle: "Bali, Kalimantan Selatan/Timur, Sulawesi, NTT/NTB",
  },
  {
    value: "Asia/Jayapura",
    label: "WIT · Asia/Jayapura",
    subtitle: "Maluku & Papua",
  },
];

interface TimezoneSelectorCardProps {
  initialTimezone: string;
}

export function TimezoneSelectorCard({
  initialTimezone,
}: TimezoneSelectorCardProps) {
  const router = useRouter();
  const normalizedInitial = TIMEZONE_OPTIONS.some(
    (opt) => opt.value === initialTimezone,
  )
    ? initialTimezone
    : "Asia/Jakarta";

  const [timezone, setTimezone] = React.useState(normalizedInitial);
  const [savedTimezone, setSavedTimezone] = React.useState(normalizedInitial);
  const [saving, setSaving] = React.useState(false);

  const isDirty = timezone !== savedTimezone;

  async function handleSave() {
    setSaving(true);
    try {
      const response = await fetch("/api/profile/timezone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone }),
      });
      const json = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !json.ok) {
        toast.error(json.error ?? "Gagal menyimpan zona waktu.");
        return;
      }
      setSavedTimezone(timezone);
      toast.success("Zona waktu diperbarui.");
      router.refresh();
    } catch {
      toast.error("Koneksi gagal saat menyimpan zona waktu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <BentoCard className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
        <span>Zona Waktu Aktif</span>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Mengatur batas pergantian hari di Hari Ini, jadwal Evaluasi Minggu, dan
        prakiraan jam lari terbaik (tanpa mengubah tanggal sesi yang sudah
        tersimpan).
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <CustomDropdown
            options={TIMEZONE_OPTIONS}
            value={timezone}
            onChange={setTimezone}
            ariaLabel="Pilih zona waktu Indonesia"
          />
        </div>
        <Button
          type="button"
          variant={isDirty ? "primary" : "secondary"}
          size="default"
          disabled={!isDirty || saving}
          onClick={handleSave}
          className="shrink-0 gap-1.5"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          <span>{saving ? "Menyimpan..." : isDirty ? "Simpan" : "Aktif"}</span>
        </Button>
      </div>
    </BentoCard>
  );
}
