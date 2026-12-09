export interface OptimalRunningWindow {
  cityLabel: string;
  windowLabel: string;
  tempC: number;
  humidityPct: number;
  precipProb: number;
  tip: string;
}

const CITY_BY_TIMEZONE: Record<
  string,
  { lat: number; lon: number; label: string; suffix: string }
> = {
  "Asia/Jakarta": {
    lat: -6.2088,
    lon: 106.8456,
    label: "Jakarta & WIB",
    suffix: "WIB",
  },
  "Asia/Makassar": {
    lat: -5.1477,
    lon: 119.4327,
    label: "Makassar & WITA",
    suffix: "WITA",
  },
  "Asia/Jayapura": {
    lat: -2.5916,
    lon: 140.669,
    label: "Jayapura & WIT",
    suffix: "WIT",
  },
};

/**
 * Fetches free hourly forecast from Open-Meteo using timezone-based city center
 * (zero user GPS stored/transmitted) and recommends the coolest low-humidity run window.
 */
export async function fetchOptimalRunningWindow(
  timezone = "Asia/Jakarta",
): Promise<OptimalRunningWindow | null> {
  const city = CITY_BY_TIMEZONE[timezone] ?? CITY_BY_TIMEZONE["Asia/Jakarta"]!;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&hourly=temperature_2m,relative_humidity_2m,precipitation_probability&forecast_days=1&timezone=${encodeURIComponent(timezone)}`;

  try {
    const res = await fetch(url, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(3_500),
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
