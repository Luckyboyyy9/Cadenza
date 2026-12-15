import { resolveWeatherCityLocation } from "@/lib/training/indonesia-cities";

export interface OptimalRunningWindow {
  cityLabel: string;
  windowLabel: string;
  tempC: number;
  humidityPct: number;
  precipProb: number;
  tip: string;
}

export interface CurrentDomicileWeather {
  cityLabel: string;
  timezoneSuffix: string;
  tempC: number;
  humidityPct: number;
  updatedHourLabel: string;
  fetchedAtMs: number;
}

/**
 * Fetches current hourly temperature & relative humidity from Open-Meteo for the
 * user's chosen Indonesian domicile city or timezone center (zero home GPS/PII sent).
 * Cached and revalidated every hour (3600s).
 */
export async function fetchCurrentDomicileWeather(
  timezone = "Asia/Jakarta",
  cityKey?: string | null,
): Promise<CurrentDomicileWeather | null> {
  const city = resolveWeatherCityLocation({ cityKey, timezone });
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m&hourly=temperature_2m,relative_humidity_2m&forecast_days=1&timezone=${encodeURIComponent(city.timezone)}`;

  try {
    const res = await fetch(url, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
      };
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        relative_humidity_2m?: number[];
      };
    };

    const nowParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: city.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    })
      .formatToParts(new Date())
      .reduce<Record<string, string>>((acc, p) => {
        acc[p.type] = p.value;
        return acc;
      }, {});
    const hh = nowParts.hour === "24" ? "00" : (nowParts.hour ?? "06");
    const targetPrefix = `${nowParts.year}-${nowParts.month}-${nowParts.day}T${hh}`;

    const times = json.hourly?.time ?? [];
    const hourIdx = times.findIndex((t) => t.startsWith(targetPrefix));

    const rawTemp =
      typeof json.current?.temperature_2m === "number"
        ? json.current.temperature_2m
        : hourIdx >= 0
          ? json.hourly?.temperature_2m?.[hourIdx]
          : undefined;
    const rawHum =
      typeof json.current?.relative_humidity_2m === "number"
        ? json.current.relative_humidity_2m
        : hourIdx >= 0
          ? json.hourly?.relative_humidity_2m?.[hourIdx]
          : undefined;

    if (typeof rawTemp !== "number" || typeof rawHum !== "number") {
      return null;
    }

    const updatedHour = json.current?.time?.slice(11, 13) ?? hh;

    return {
      cityLabel: city.label,
      timezoneSuffix: city.suffix,
      tempC: Math.round(rawTemp),
      humidityPct: Math.max(20, Math.min(100, Math.round(rawHum))),
      updatedHourLabel: `${updatedHour.padStart(2, "0")}:00 ${city.suffix}`,
      fetchedAtMs: Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * Fetches free hourly forecast from Open-Meteo using chosen Indonesian domicile city
 * or timezone city-center coordinates (zero user home address/GPS stored/transmitted)
 * and recommends the coolest low-humidity run window.
 */
export async function fetchOptimalRunningWindow(
  timezone = "Asia/Jakarta",
  cityKey?: string | null,
): Promise<OptimalRunningWindow | null> {
  const city = resolveWeatherCityLocation({ cityKey, timezone });
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&hourly=temperature_2m,relative_humidity_2m,precipitation_probability&forecast_days=1&timezone=${encodeURIComponent(city.timezone)}`;

  try {
    const res = await fetch(url, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(1_800),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        relative_humidity_2m?: number[];
        precipitation_probability?: number[];
      };
    };

    const times = json.hourly?.time ?? [];
    const temps = json.hourly?.temperature_2m ?? [];
    const hums = json.hourly?.relative_humidity_2m ?? [];
    const precs = json.hourly?.precipitation_probability ?? [];

    const candidates: Array<{
      hour: number;
      tempC: number;
      humidityPct: number;
      precipProb: number;
      score: number;
    }> = [];

    for (let i = 0; i < times.length; i++) {
      const hourStr = times[i]?.slice(11, 13);
      const hour = Number(hourStr);
      if (!Number.isInteger(hour)) continue;
      // Evaluate realistic morning (05-08) & late afternoon/evening (16-19) running windows
      if (!((hour >= 5 && hour <= 8) || (hour >= 16 && hour <= 19))) {
        continue;
      }
      const tempC = temps[i];
      const humidityPct = hums[i];
      const precipProb = precs[i] ?? 0;
      if (typeof tempC !== "number" || typeof humidityPct !== "number") {
        continue;
      }

      const thermalScore =
        tempC + Math.max(0, humidityPct - 55) * 0.08 + precipProb * 0.04;
      candidates.push({
        hour,
        tempC: Math.round(tempC),
        humidityPct: Math.round(humidityPct),
        precipProb: Math.round(precipProb),
        score: thermalScore,
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.score - b.score);
    const best = candidates[0]!;
    const endHour = (best.hour + 1) % 24;
    const pad = (h: number) => String(h).padStart(2, "0");

    const tip =
      best.tempC >= 28 || best.humidityPct >= 80
        ? "Kelembapan cukup tinggi: dahulukan detak jantung Zona 2 daripada memaksa pace."
        : "Kondisi relatif nyaman untuk menjaga ritme lari dan efisiensi detak jantung.";

    return {
      cityLabel: city.label,
      windowLabel: `${pad(best.hour)}:00–${pad(endHour)}:30 ${city.suffix}`,
      tempC: best.tempC,
      humidityPct: best.humidityPct,
      precipProb: best.precipProb,
      tip,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches approximate temperature and dew point for a recent run hour using
 * domicile city center or timezone city-center coordinates (zero user GPS stored/transmitted).
 * Returns null gracefully if the run is > 14 days old, offline, or Open-Meteo fails.
 */
export async function fetchRunWeatherContext(options: {
  startedAtIso: string;
  timezone?: string;
  cityKey?: string | null;
}): Promise<{ tempC: number; dewPointC: number } | null> {
  const startedMs = Date.parse(options.startedAtIso);
  if (!Number.isFinite(startedMs)) return null;

  const ageDays = (Date.now() - startedMs) / 86_400_000;
  if (ageDays > 13.5 || ageDays < -1) return null;

  const tz = options.timezone ?? "Asia/Jakarta";
  const city = resolveWeatherCityLocation({
    cityKey: options.cityKey,
    timezone: tz,
  });
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&hourly=temperature_2m,dew_point_2m&past_days=14&forecast_days=1&timezone=${encodeURIComponent(tz)}`;

  try {
    const res = await fetch(url, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(1_800),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        dew_point_2m?: number[];
      };
    };

    const times = json.hourly?.time ?? [];
    const temps = json.hourly?.temperature_2m ?? [];
    const dews = json.hourly?.dew_point_2m ?? [];

    // Match local YYYY-MM-DDTHH hour prefix in target timezone
    const localParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    })
      .formatToParts(new Date(startedMs))
      .reduce<Record<string, string>>((acc, part) => {
        acc[part.type] = part.value;
        return acc;
      }, {});
    const targetPrefix = `${localParts.year}-${localParts.month}-${localParts.day}T${localParts.hour === "24" ? "00" : localParts.hour}`;

    const idx = times.findIndex((t) => t.startsWith(targetPrefix));
    if (idx < 0) return null;

    const tempC = temps[idx];
    const dewPointC = dews[idx];
    if (typeof tempC !== "number" || typeof dewPointC !== "number") {
      return null;
    }

    return {
      tempC: Math.round(tempC * 10) / 10,
      dewPointC: Math.round(dewPointC * 10) / 10,
    };
  } catch {
    return null;
  }
}
