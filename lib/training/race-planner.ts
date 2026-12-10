import { formatPaceWindowId } from "@/lib/i18n/training-ui";
import type { HeartRateRange, RaceSurface } from "@/types/training";

export interface RaceSegmentStrategy {
  phaseLabel: string;
  distanceRangeLabel: string;
  guidance: string;
  rpeLabel: string;
}

export interface RaceNutritionPlan {
  hydrationMlPerHour: number;
  carbsGramsPerHourLabel: string;
  sodiumMgPerHourLabel: string;
  intervalSchedule: string;
  fuelingTip: string;
}

export interface RacePrepItem {
  window: string;
  text: string;
}

export interface RaceDayPlan {
  surface: RaceSurface;
  distanceKmLabel: string;
  estimatedDurationLabel: string;
  segments: RaceSegmentStrategy[];
  nutrition: RaceNutritionPlan;
  prepChecklist: RacePrepItem[];
  trailGear: string[];
  altitudeGuidance: string | null;
  disclaimer: string;
}

function formatHoursMinutes(seconds: number): string {
  const safeS = Math.max(600, Math.round(seconds));
  const hrs = Math.floor(safeS / 3600);
  const mins = Math.round((safeS % 3600) / 60);
  if (hrs <= 0) return `${mins} menit`;
  return mins > 0 ? `${hrs} jam ${mins} menit` : `${hrs} jam`;
}

function formatKmBound(km: number): string {
  return (Math.round(km * 10) / 10).toString().replace(".", ",");
}

/**
 * FR-51 & FR-52: Deterministic Race-Day Planner & Trail/Ultra Nutrition, Gear,
 * and Altitude Acclimatization guide. Pure function; zero LLM calls or medical claims.
 */
export function buildRaceDayPlan(options: {
  distanceM: number;
  plannedDurationS: number;
  surface: RaceSurface;
  elevationGainM?: number | null;
  targetPaceLowS?: number | null;
  targetPaceHighS?: number | null;
  targetHr?: HeartRateRange | null;
  isHardRace?: boolean;
}): RaceDayPlan {
  const distKm = Math.max(1, options.distanceM / 1000);
  const durationS = Math.max(900, options.plannedDurationS);
  const durationMinutes = durationS / 60;
  const isTrail = options.surface === "trail";
  const elev = options.elevationGainM ?? 0;
  const isHard = options.isHardRace !== false;

  const s1End = distKm * 0.3;
  const s2End = distKm * 0.75;

  const roadBasePace =
    options.targetPaceLowS && options.targetPaceHighS
      ? Math.round((options.targetPaceLowS + options.targetPaceHighS) / 2)
      : Math.round(durationS / distKm);

  const hrZoneNote = options.targetHr
    ? `jaga detak jantung di sekitar ${options.targetHr.minBpm}–${options.targetHr.maxBpm} denyut/menit`
    : "jaga napas tetap ritmis dan terkontrol";

  const segments: RaceSegmentStrategy[] = isTrail
    ? [
        {
          phaseLabel: "Start & Tanjakan Awal (0–30%)",
          distanceRangeLabel: `0 – ${formatKmBound(s1End)} km`,
          guidance: `Mulai konservatif agar jantung tidak melonjak dini. Di tanjakan curam, beralih cepat ke power hiking sambil ${hrZoneNote}.`,
          rpeLabel: isHard ? "Usaha 5–6/10" : "Usaha 4/10",
        },
        {
          phaseLabel: "Jalur Tengah & Manajemen Energi (30–75%)",
          distanceRangeLabel: `${formatKmBound(s1End)} – ${formatKmBound(s2End)} km`,
          guidance:
            "Pertahankan ritme konsisten tanpa memaksakan pace di turunan teknis. Isi ulang air dan karbohidrat tepat waktu di pos penyegar.",
          rpeLabel: isHard ? "Usaha 6–7/10" : "Usaha 4–5/10",
        },
        {
          phaseLabel: "Dorongan Akhir Menuju Finis (75–100%)",
          distanceRangeLabel: `${formatKmBound(s2End)} – ${formatKmBound(distKm)} km`,
          guidance:
            "Jika kaki dan energi masih stabil setelah pos terakhir, tingkatkan fokus di jalur datar atau turunan landai hingga garis finis.",
          rpeLabel: isHard ? "Usaha 7–8/10" : "Usaha 5/10",
        },
      ]
    : [
        {
          phaseLabel: "Start Terkontrol (0–30%)",
          distanceRangeLabel: `0 – ${formatKmBound(s1End)} km`,
          guidance: isHard
            ? `Buka sekitar ${formatPaceWindowId(roadBasePace + 5, roadBasePace + 10)} (sedikit lebih tenang) dan ${hrZoneNote}.`
            : `Mulai santai sekitar ${formatPaceWindowId(roadBasePace + 8, roadBasePace + 8)} sambil menikmati suasana lomba.`,
          rpeLabel: isHard ? "Usaha 5–6/10" : "Usaha 4/10",
        },
        {
          phaseLabel: "Ritme Target Stabil (30–75%)",
          distanceRangeLabel: `${formatKmBound(s1End)} – ${formatKmBound(s2End)} km`,
          guidance: isHard
            ? `Masuk ke target utama di kisaran ${formatPaceWindowId(Math.max(180, roadBasePace - 2), roadBasePace + 4)} sambil jaga kelonggaran bahu dan langkah.`
            : `Jaga ritme nyaman di ${formatPaceWindowId(roadBasePace, roadBasePace)} tanpa terburu-buru mengejar pelari lain.`,
          rpeLabel: isHard ? "Usaha 6–7/10" : "Usaha 4–5/10",
        },
        {
          phaseLabel: "Finis Kuat (75–100%)",
          distanceRangeLabel: `${formatKmBound(s2End)} – ${formatKmBound(distKm)} km`,
          guidance: isHard
            ? `Jika masih bertenaga, percepat bertahap menuju ${formatPaceWindowId(Math.max(180, roadBasePace - 6), Math.max(180, roadBasePace - 6))} sampai garis finis.`
            : "Tutup sisa jarak dengan senyum dan langkah rileks tanpa sprint berlebihan.",
          rpeLabel: isHard ? "Usaha 8–9/10" : "Usaha 5/10",
        },
      ];

  const heatOrElevBonusMl = isTrail || elev >= 1000 ? 100 : 0;
  let nutrition: RaceNutritionPlan;
  if (durationMinutes < 60) {
    nutrition = {
      hydrationMlPerHour: 400 + heatOrElevBonusMl,
      carbsGramsPerHourLabel: "0–20 gram/jam",
      sodiumMgPerHourLabel: "250–400 mg/jam",
      intervalSchedule:
        "Ambil 2–3 teguk air atau minuman isotonik di pos minum sekitar pertengahan lomba.",
      fuelingTip:
        "Untuk durasi di bawah 1 jam, sarapan ringan kaya karbohidrat 2 jam sebelum start sudah mencukupi kebutuhan energi utama.",
    };
  } else if (durationMinutes <= 150) {
    nutrition = {
      hydrationMlPerHour: 550 + heatOrElevBonusMl,
      carbsGramsPerHourLabel: "30–60 gram/jam",
      sodiumMgPerHourLabel: "400–600 mg/jam",
      intervalSchedule:
        "Minum teratur setiap 15–20 menit (3–4 teguk) dan konsumsi 1 gel energi atau kurma setiap 30–40 menit.",
      fuelingTip:
        "Latih pencernaan dengan merek gel atau minuman elektrolit yang sama saat sesi Lari Panjang sebelum hari lomba.",
    };
  } else {
    nutrition = {
      hydrationMlPerHour: 650 + heatOrElevBonusMl,
      carbsGramsPerHourLabel: "60–80 gram/jam",
      sodiumMgPerHourLabel: "500–750 mg/jam",
      intervalSchedule:
        "Disiplin minum setiap 15 menit (3–4 teguk) dan asup karbohidrat + natrium terukur setiap 25–30 menit sebelum merasa haus atau lapar.",
      fuelingTip:
        "Kombinasikan gel energi, minuman isotonik, dan makanan padat ringan (pisang, roti lembut, atau kentang rebus di pos) agar lambung tetap nyaman di jam ke-3+.",
    };
  }

  const prepChecklist: RacePrepItem[] = [
    {
      window: "H-7 s.d. H-4",
      text: "Kurangi volume latihan berat sesuai fase Pengurangan Beban dan prioritaskan tidur 7–8 jam setiap malam.",
    },
    {
      window: "H-3 s.d. H-2",
      text: "Tingkatkan porsi karbohidrat familiar (nasi, roti, buah) tanpa mencoba menu pedas/baru serta pantau prakiraan cuaca lokasi lomba.",
    },
    {
      window: "H-1",
      text: "Siapkan nomor dada (BIB), sepatu yang sudah teruji, baterai jam tangan 100%, serta siapkan botol/soft flask lebih awal.",
    },
    {
      window: "Hari H",
      text: "Sarapan ringan 2–3 jam sebelum start, lakukan pemanasan 8–10 menit, dan kendalikan emosi di 2 km pertama.",
    },
  ];

  const trailGear =
    isTrail || distKm > 42
      ? [
          "Rompi hidrasi (hydration vest) atau minimal dua botol lembut (kapasitas total ≥ 1 liter)",
          "Jaket tahan angin dan hujan (windbreaker/waterproof) sesuai standar panitia",
          "Lampu kepala (headlamp) dengan baterai cadangan bila start dini hari atau berpotensi finis malam",
          "Peluit darurat, selimut termal darurat, dan perlengkapan P3K dasar (plester lecet & perban elastis)",
          "Ponsel baterai penuh dalam kantong tahan air + nomor darurat panitia tersimpan",
        ]
      : [];

  const altitudeGuidance =
    isTrail || elev >= 1500
      ? `Dengan rute medan Trail${elev > 0 ? ` dan Total Tanjakan sekitar ${elev.toLocaleString("id-ID")} meter` : ""}, udara di ketinggian cenderung lebih tipis dan dingin. Turunkan target intensitas 10–15% di jam-jam awal tanjakan panjang, utamakan pernapasan terkontrol di bawah batas atas Zona 3, dan ikuti instruksi aklimatisasi serta perlengkapan wajib dari penyelenggara.`
      : null;

  return {
    surface: options.surface,
    distanceKmLabel: `${formatKmBound(distKm)} km`,
    estimatedDurationLabel: formatHoursMinutes(durationS),
    segments,
    nutrition,
    prepChecklist,
    trailGear,
    altitudeGuidance,
    disclaimer:
      "Panduan strategi, nutrisi, perlengkapan wajib, dan ketinggian ini merupakan acuan umum non-medis. Selalu patuhi aturan resmi dan daftar perlengkapan wajib penyelenggara lomba.",
  };
}
