export type IndonesiaTimezone =
  "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura";

export interface IndonesiaCityPreset {
  key: string;
  name: string;
  province: string;
  timezone: IndonesiaTimezone;
  tzSuffix: "WIB" | "WITA" | "WIT";
  lat: number;
  lon: number;
}

/**
 * Privacy-safe catalog of major Indonesian cities across WIB, WITA, and WIT.
 * Stores city-center coordinates only (never user home addresses or device GPS)
 * for Open-Meteo weather forecasts (FR-38, FR-46) and timezone alignment (FR-2).
 */
export const INDONESIA_CITIES: ReadonlyArray<IndonesiaCityPreset> = [
  // WIB (Asia/Jakarta)
  {
    key: "jakarta",
    name: "Jakarta",
    province: "DKI Jakarta",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -6.2088,
    lon: 106.8456,
  },
  {
    key: "bogor",
    name: "Bogor",
    province: "Jawa Barat",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -6.5971,
    lon: 106.806,
  },
  {
    key: "depok",
    name: "Depok",
    province: "Jawa Barat",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -6.4025,
    lon: 106.7942,
  },
  {
    key: "tangerang",
    name: "Tangerang",
    province: "Banten",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -6.1783,
    lon: 106.6319,
  },
  {
    key: "bekasi",
    name: "Bekasi",
    province: "Jawa Barat",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -6.2383,
    lon: 106.9756,
  },
  {
    key: "bandung",
    name: "Bandung",
    province: "Jawa Barat",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -6.9175,
    lon: 107.6191,
  },
  {
    key: "semarang",
    name: "Semarang",
    province: "Jawa Tengah",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -6.9667,
    lon: 110.4167,
  },
  {
    key: "solo",
    name: "Surakarta (Solo)",
    province: "Jawa Tengah",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -7.5755,
    lon: 110.8243,
  },
  {
    key: "yogyakarta",
    name: "Yogyakarta",
    province: "DI Yogyakarta",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -7.7956,
    lon: 110.3695,
  },
  {
    key: "malang",
    name: "Malang",
    province: "Jawa Timur",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -7.9666,
    lon: 112.6326,
  },
  {
    key: "surabaya",
    name: "Surabaya",
    province: "Jawa Timur",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -7.2575,
    lon: 112.7521,
  },
  {
    key: "medan",
    name: "Medan",
    province: "Sumatra Utara",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: 3.5952,
    lon: 98.6722,
  },
  {
    key: "padang",
    name: "Padang",
    province: "Sumatra Barat",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -0.9471,
    lon: 100.4172,
  },
  {
    key: "pekanbaru",
    name: "Pekanbaru",
    province: "Riau",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: 0.5071,
    lon: 101.4478,
  },
  {
    key: "batam",
    name: "Batam",
    province: "Kepulauan Riau",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: 1.0456,
    lon: 104.0305,
  },
  {
    key: "palembang",
    name: "Palembang",
    province: "Sumatra Selatan",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -2.9761,
    lon: 104.7754,
  },
  {
    key: "bandar-lampung",
    name: "Bandar Lampung",
    province: "Lampung",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -5.45,
    lon: 105.2667,
  },
  {
    key: "pontianak",
    name: "Pontianak",
    province: "Kalimantan Barat",
    timezone: "Asia/Jakarta",
    tzSuffix: "WIB",
    lat: -0.0263,
    lon: 109.3425,
  },
  // WITA (Asia/Makassar)
  {
    key: "denpasar",
    name: "Denpasar (Bali)",
    province: "Bali",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: -8.6705,
    lon: 115.2126,
  },
  {
    key: "mataram",
    name: "Mataram (Lombok)",
    province: "Nusa Tenggara Barat",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: -8.5833,
    lon: 116.1167,
  },
  {
    key: "kupang",
    name: "Kupang",
    province: "Nusa Tenggara Timur",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: -10.1772,
    lon: 123.607,
  },
  {
    key: "banjarmasin",
    name: "Banjarmasin",
    province: "Kalimantan Selatan",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: -3.3194,
    lon: 114.5908,
  },
  {
    key: "balikpapan",
    name: "Balikpapan",
    province: "Kalimantan Timur",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: -1.2379,
    lon: 116.8529,
  },
  {
    key: "samarinda",
    name: "Samarinda",
    province: "Kalimantan Timur",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: -0.5022,
    lon: 117.1536,
  },
  {
    key: "makassar",
    name: "Makassar",
    province: "Sulawesi Selatan",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: -5.1477,
    lon: 119.4327,
  },
  {
    key: "manado",
    name: "Manado",
    province: "Sulawesi Utara",
    timezone: "Asia/Makassar",
    tzSuffix: "WITA",
    lat: 1.4748,
    lon: 124.8421,
  },
  // WIT (Asia/Jayapura)
  {
    key: "ambon",
    name: "Ambon",
    province: "Maluku",
    timezone: "Asia/Jayapura",
    tzSuffix: "WIT",
    lat: -3.6954,
    lon: 128.1814,
  },
  {
    key: "jayapura",
    name: "Jayapura",
    province: "Papua",
    timezone: "Asia/Jayapura",
    tzSuffix: "WIT",
    lat: -2.5916,
    lon: 140.669,
  },
];

const FALLBACK_CITY_BY_TIMEZONE: Record<
  string,
  {
    lat: number;
    lon: number;
    label: string;
    suffix: "WIB" | "WITA" | "WIT";
    timezone: IndonesiaTimezone;
  }
> = {
  "Asia/Jakarta": {
    lat: -6.2088,
    lon: 106.8456,
    label: "Jakarta & WIB",
    suffix: "WIB",
    timezone: "Asia/Jakarta",
  },
  "Asia/Makassar": {
    lat: -5.1477,
    lon: 119.4327,
    label: "Makassar & WITA",
    suffix: "WITA",
    timezone: "Asia/Makassar",
  },
  "Asia/Jayapura": {
    lat: -2.5916,
    lon: 140.669,
    label: "Jayapura & WIT",
    suffix: "WIT",
    timezone: "Asia/Jayapura",
  },
};

export function findIndonesianCityByKey(
  cityKey: string | null | undefined,
): IndonesiaCityPreset | undefined {
  if (!cityKey) return undefined;
  return INDONESIA_CITIES.find((c) => c.key === cityKey);
}

export function resolveWeatherCityLocation(options: {
  cityKey?: string | null;
  timezone?: string | null;
}): {
  lat: number;
  lon: number;
  label: string;
  suffix: "WIB" | "WITA" | "WIT";
  timezone: IndonesiaTimezone;
} {
  const matched = findIndonesianCityByKey(options.cityKey);
  if (matched) {
    return {
      lat: matched.lat,
      lon: matched.lon,
      label: `${matched.name} · ${matched.tzSuffix}`,
      suffix: matched.tzSuffix,
      timezone: matched.timezone,
    };
  }
  const tz = options.timezone ?? "Asia/Jakarta";
  return (
    FALLBACK_CITY_BY_TIMEZONE[tz] ?? FALLBACK_CITY_BY_TIMEZONE["Asia/Jakarta"]!
  );
}
