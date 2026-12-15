"use client";

import * as React from "react";
import { Check, Globe2, Loader2, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  findIndonesianCityByKey,
  INDONESIA_CITIES,
} from "@/lib/training/indonesia-cities";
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

const DEFAULT_CITY_VALUE = "__default__";

interface TimezoneSelectorCardProps {
  initialTimezone: string;
  initialCityKey?: string | null;
}

export function TimezoneSelectorCard({
  initialTimezone,
  initialCityKey = null,
}: TimezoneSelectorCardProps) {
  const router = useRouter();
  const normalizedInitialTz = TIMEZONE_OPTIONS.some(
    (opt) => opt.value === initialTimezone,
  )
    ? initialTimezone
    : "Asia/Jakarta";
  const normalizedInitialCity =
    initialCityKey && findIndonesianCityByKey(initialCityKey)
      ? initialCityKey
      : DEFAULT_CITY_VALUE;

  const [timezone, setTimezone] = React.useState(normalizedInitialTz);
  const [savedTimezone, setSavedTimezone] = React.useState(normalizedInitialTz);
  const [cityKey, setCityKey] = React.useState(normalizedInitialCity);
  const [savedCityKey, setSavedCityKey] = React.useState(normalizedInitialCity);
  const [saving, setSaving] = React.useState(false);

  const cityOptions: DropdownOption[] = React.useMemo(
    () => [
      {
        value: DEFAULT_CITY_VALUE,
        label: "Default Wilayah Zona Waktu",
        subtitle: "Gunakan kota acuan utama WIB / WITA / WIT",
      },
      ...INDONESIA_CITIES.map((city) => ({
        value: city.key,
        label: city.name,
        subtitle: `${city.province} · ${city.tzSuffix}`,
      })),
    ],
    [],
  );

  const isDirty = timezone !== savedTimezone || cityKey !== savedCityKey;

  const handleCityChange = (nextCityValue: string) => {
    setCityKey(nextCityValue);
    if (nextCityValue !== DEFAULT_CITY_VALUE) {
      const matched = findIndonesianCityByKey(nextCityValue);
      if (matched) {
        setTimezone(matched.timezone);
      }
    }
  };

  async function handleSave() {
    setSaving(true);
    try {
      const payloadCityKey = cityKey === DEFAULT_CITY_VALUE ? null : cityKey;
      const response = await fetch("/api/profile/timezone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timezone,
          cityKey: payloadCityKey,
        }),
      });
      const json = (await response.json()) as {
        ok?: boolean;
        error?: string;
        timezone?: string;
        cityKey?: string | null;
      };
      if (!response.ok || !json.ok) {
        toast.error(json.error ?? "Gagal menyimpan domisili dan zona waktu.");
        return;
      }
      const nextTz = json.timezone ?? timezone;
      const nextCity = json.cityKey ?? DEFAULT_CITY_VALUE;
      setTimezone(nextTz);
      setSavedTimezone(nextTz);
      setCityKey(nextCity);
      setSavedCityKey(nextCity);
      toast.success(
        json.cityKey
          ? "Domisili kota & zona waktu diperbarui."
          : "Zona waktu diperbarui.",
      );
      router.refresh();
    } catch {
      toast.error("Koneksi gagal saat menyimpan domisili dan zona waktu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-3.5">
      <div className="flex items-center gap-2 text-base font-bold tracking-tight text-foreground">
        <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
        <span>Domisili & Zona Waktu Aktif</span>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Pilih kota domisili agar prakiraan Jam Lari Terbaik dan konteks cuaca
        sesuai kota Anda (hanya menyimpan nama kota, tanpa alamat jalan atau GPS
        rumah), serta otomatis menyesuaikan batas hari WIB/WITA/WIT.
      </p>

      <div className="space-y-2.5">
        <div>
          <label
            htmlFor="profile-domicile-city"
            className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-foreground"
          >
            <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>Kota / Kabupaten Domisili</span>
          </label>
          <CustomDropdown
            id="profile-domicile-city"
            searchable
            searchPlaceholder="Cari Bandung, Surabaya, Denpasar..."
            options={cityOptions}
            value={cityKey}
            onChange={handleCityChange}
            ariaLabel="Pilih kota atau kabupaten domisili"
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="profile-timezone"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-foreground"
            >
              <Globe2 className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              <span>Zona Waktu</span>
            </label>
            <CustomDropdown
              id="profile-timezone"
              options={TIMEZONE_OPTIONS}
              value={timezone}
              onChange={(nextTz) => {
                setTimezone(nextTz);
                if (cityKey !== DEFAULT_CITY_VALUE) {
                  const currentCity = findIndonesianCityByKey(cityKey);
                  if (currentCity && currentCity.timezone !== nextTz) {
                    setCityKey(DEFAULT_CITY_VALUE);
                  }
                }
              }}
              ariaLabel="Pilih zona waktu Indonesia"
            />
          </div>
          <Button
            type="button"
            variant={isDirty ? "primary" : "secondary"}
            size="default"
            disabled={!isDirty || saving}
            onClick={handleSave}
            className="min-h-[44px] shrink-0 gap-1.5"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : !isDirty ? (
              <Check
                className="h-4 w-4 text-zone-easy-strong dark:text-zone-easy"
                aria-hidden="true"
              />
            ) : null}
            <span>
              {saving ? "Menyimpan..." : isDirty ? "Simpan" : "Tersimpan"}
            </span>
          </Button>
        </div>
      </div>
    </section>
  );
}
