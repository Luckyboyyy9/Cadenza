import { formatPaceWindowId } from "@/lib/i18n/training-ui";
import type { HeartRateRange, RaceSurface } from "@/types/training";

export interface RaceSegmentStrategy {
  phaseLabel: string;
  distanceRangeLabel: string;
  guidance: string;
  rpeLabel: string;
}

export interface RaceNutritionPlan {
  hydrationRangeMlPerHourLabel: string;
  carbsRangeGramsPerHourLabel: string;
  sodiumRangeMgPerHourLabel: string;
  intervalSchedule: string;
  fuelingTip: string;
  sourceCitation: string;
}

export interface RacePrepItem {
  window: string;
  text: string;
}

export interface RaceDayPlan {
  surface: RaceSurface;
  distanceKmLabel: string;
  estimatedDurationLabel: string;
  paceSourceLabel: string | null;
  segments: RaceSegmentStrategy[];
  nutrition: RaceNutritionPlan;
  safetyWarnings: string[];
  prepChecklist: RacePrepItem[];
  trailGear: string[];
  altitudeGuidance: string | null;
  altitudeDangerSigns: string | null;
  disclaimer: string;
}

function formatHoursMinutes(seconds: number): string {
  const safeS = Math.max(600, Math.round(seconds));
  const totalMins = Math.max(10, Math.round(safeS / 60));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs <= 0) return `${mins} menit`;
  return mins > 0 ? `${hrs} jam ${mins} menit` : `${hrs} jam`;
}

function formatKmBound(km: number): string {
  return (Math.round(km * 10) / 10).toString().replace(".", ",");
}

/**
 * FR-51 & FR-52: Deterministic Race-Day Planner & Trail/Ultra Nutrition, Gear,
 * and Altitude Adaptation guide grounded in ACSM (2007), ISSN/Jeukendrup, and WMS guidelines.
 * Pure function; zero LLM calls, zero supplement/drug prescriptions, non-medical.
 */
export function buildRaceDayPlan(options: {
  distanceM: number;
  plannedDurationS: number;
  surface: RaceSurface;
  elevationGainM?: number | null;
  maxAltitudeM?: number | null;
  targetTimeS?: number | null;
  predictedExpectedS?: number | null;
  targetHr?: HeartRateRange | null;
  isHardRace?: boolean;
}): RaceDayPlan {
  const distKm = Math.max(1, options.distanceM / 1000);
  const durationS = Math.max(900, options.plannedDurationS);
  const durationMinutes = durationS / 60;
  const isTrail = options.surface === "trail";
  const maxAltitudeM = options.maxAltitudeM ?? null;
  const isHard = options.isHardRace !== false;

  const s1End = distKm * 0.3;
  const s2End = distKm * 0.75;

  const canComputeRoadPace =
    !isTrail &&
    options.distanceM <= 42_195 &&
    ((typeof options.targetTimeS === "number" && options.targetTimeS > 0) ||
      (typeof options.predictedExpectedS === "number" &&
        options.predictedExpectedS > 0));

  const referenceFinishS = canComputeRoadPace
    ? typeof options.targetTimeS === "number" && options.targetTimeS > 0
      ? options.targetTimeS
      : (options.predictedExpectedS ?? null)
    : null;

  const roadBasePace =
    referenceFinishS !== null ? Math.round(referenceFinishS / distKm) : null;

  const paceSourceLabel =
    referenceFinishS !== null
      ? typeof options.targetTimeS === "number" && options.targetTimeS > 0
        ? "Sumber strategi: Target waktu Anda — target latihan, bukan jaminan waktu finis."
        : "Sumber strategi: Prediksi Lomba — target latihan, bukan jaminan waktu finis."
      : null;

  const hrZoneNote = options.targetHr
    ? `jaga detak jantung di sekitar ${options.targetHr.minBpm}–${options.targetHr.maxBpm} denyut/menit`
    : "jaga napas tetap ritmis dan terkontrol";

  const segments: RaceSegmentStrategy[] = isTrail
    ? [
        {
          phaseLabel: "Start & Tanjakan Awal (0–30%)",
          distanceRangeLabel: `0 – ${formatKmBound(s1End)} km`,
          guidance: `Mulai konservatif agar jantung tidak melonjak dini. Di tanjakan curam, beralih cepat ke jalan cepat menanjak sambil ${hrZoneNote}.`,
          rpeLabel: isHard ? "Usaha 5–6/10" : "Usaha 4/10",
        },
        {
          phaseLabel: "Jalur Tengah & Manajemen Energi (30–75%)",
          distanceRangeLabel: `${formatKmBound(s1End)} – ${formatKmBound(s2End)} km`,
          guidance:
            "Pertahankan ritme konsisten tanpa memaksakan kecepatan di turunan teknis. Isi ulang cairan dan karbohidrat ringan secara teratur.",
          rpeLabel: isHard ? "Usaha 6–7/10" : "Usaha 4–5/10",
        },
        {
          phaseLabel: "Dorongan Akhir Menuju Finis (75–100%)",
          distanceRangeLabel: `${formatKmBound(s2End)} – ${formatKmBound(distKm)} km`,
          guidance:
            "Jika kaki dan energi masih stabil setelah pos terakhir, tingkatkan fokus dengan Skala Usaha terkendali hingga garis finis.",
          rpeLabel: isHard ? "Usaha 7–8/10" : "Usaha 5/10",
        },
      ]
    : roadBasePace !== null
      ? [
          {
            phaseLabel: "Start Terkontrol (0–30%)",
            distanceRangeLabel: `0 – ${formatKmBound(s1End)} km`,
            guidance: isHard
              ? `Target latihan ${formatPaceWindowId(roadBasePace + 5, roadBasePace + 10)} (sedikit lebih tenang) dan ${hrZoneNote}.`
              : `Mulai santai sekitar ${formatPaceWindowId(roadBasePace + 8, roadBasePace + 12)} sambil menikmati lomba.`,
            rpeLabel: isHard ? "Usaha 5–6/10" : "Usaha 4/10",
          },
          {
            phaseLabel: "Ritme Target Stabil (30–75%)",
            distanceRangeLabel: `${formatKmBound(s1End)} – ${formatKmBound(s2End)} km`,
            guidance: isHard
              ? `Masuk ke target latihan utama ${formatPaceWindowId(Math.max(180, roadBasePace - 2), roadBasePace + 4)} sambil jaga kelonggaran bahu dan langkah.`
              : `Jaga ritme nyaman di kisaran ${formatPaceWindowId(roadBasePace, roadBasePace + 5)}.`,
            rpeLabel: isHard ? "Usaha 6–7/10" : "Usaha 4–5/10",
          },
          {
            phaseLabel: "Finis Kuat (75–100%)",
            distanceRangeLabel: `${formatKmBound(s2End)} – ${formatKmBound(distKm)} km`,
            guidance: isHard
              ? `Jika masih bertenaga, tingkatkan menuju target latihan ${formatPaceWindowId(Math.max(180, roadBasePace - 6), roadBasePace)} sampai garis finis.`
              : "Tutup sisa jarak dengan langkah rileks tanpa sprint berlebihan.",
            rpeLabel: isHard ? "Usaha 8–9/10" : "Usaha 5/10",
          },
        ]
      : [
          {
            phaseLabel: "Start Terkontrol (0–30%)",
            distanceRangeLabel: `0 – ${formatKmBound(s1End)} km`,
            guidance: `Mulai konservatif berdasarkan Skala Usaha nyaman sambil ${hrZoneNote}.`,
            rpeLabel: isHard ? "Usaha 5–6/10" : "Usaha 4/10",
          },
          {
            phaseLabel: "Ritme Stabil (30–75%)",
            distanceRangeLabel: `${formatKmBound(s1End)} – ${formatKmBound(s2End)} km`,
            guidance: `Pertahankan irama napas teratur dan ${hrZoneNote}.`,
            rpeLabel: isHard ? "Usaha 6–7/10" : "Usaha 4–5/10",
          },
          {
            phaseLabel: "Finis Kuat (75–100%)",
            distanceRangeLabel: `${formatKmBound(s2End)} – ${formatKmBound(distKm)} km`,
            guidance:
              "Sesuaikan percepatan hanya bila detak jantung dan kondisi kaki tetap aman hingga garis finis.",
            rpeLabel: isHard ? "Usaha 7–8/10" : "Usaha 5/10",
          },
        ];

  const isHeatOrTrail = isTrail || (options.elevationGainM ?? 0) >= 800;
  let nutrition: RaceNutritionPlan;
  if (durationMinutes < 60) {
    nutrition = {
      hydrationRangeMlPerHourLabel: "350–550 ml/jam",
      carbsRangeGramsPerHourLabel: "0–20 gram/jam",
      sodiumRangeMgPerHourLabel: "0–300 mg/jam",
      intervalSchedule:
        "Minum seperlunya sesuai rasa haus (2–4 teguk) saat melewati pos minum.",
      fuelingTip:
        "Untuk durasi di bawah 1 jam, sarapan ringan karbohidrat familiar 2 jam sebelum start umumnya sudah mencukupi tanpa perlu gel tambahan.",
      sourceCitation:
        "Acuan rentang: ACSM Position Stand on Exercise and Fluid Replacement.",
    };
  } else if (durationMinutes <= 150) {
    nutrition = {
      hydrationRangeMlPerHourLabel: isHeatOrTrail
        ? "450–750 ml/jam"
        : "400–650 ml/jam",
      carbsRangeGramsPerHourLabel: "30–60 gram/jam",
      sodiumRangeMgPerHourLabel: "300–600 mg/jam",
      intervalSchedule:
        "Minum sesuai rasa haus setiap 15–20 menit (3–4 teguk) dan ambil sumber karbohidrat sederhana tiap 30–40 menit.",
      fuelingTip:
        "Uji makanan atau minuman lomba yang sama saat sesi Lari Panjang agar perut beradaptasi; hindari mencoba produk baru di hari H.",
      sourceCitation:
        "Acuan rentang: ACSM Position Stand on Exercise and Fluid Replacement (karbohidrat 30–60 g/jam & natrium ~500–700 mg/liter).",
    };
  } else {
    nutrition = {
      hydrationRangeMlPerHourLabel: isHeatOrTrail
        ? "500–800 ml/jam"
        : "450–750 ml/jam",
      carbsRangeGramsPerHourLabel: "60–90 gram/jam",
      sodiumRangeMgPerHourLabel: "400–700 mg/jam",
      intervalSchedule:
        "Minum teratur sesuai rasa haus setiap 15–20 menit (jangan memaksa minum berlebih saat tidak haus) dan asup karbohidrat bertahap setiap 25–30 menit.",
      fuelingTip:
        "Kombinasikan minuman elektrolit dan makanan ringan familiar (pisang, roti lembut, kentang rebus, atau gel yang sudah diuji saat latihan).",
      sourceCitation:
        "Acuan rentang: ACSM Fluid Replacement & konsensus oksidasi karbohidrat olahraga ketahanan (ISSN).",
    };
  }

  const safetyWarnings = [
    "Minum sesuai rasa haus dan jangan berlebihan — minum cairan berlebih dapat menyebabkan hiponatremia (kadar garam darah terlalu rendah akibat minum berlebihan).",
    "Selalu ikuti aturan resmi dan daftar perlengkapan wajib dari penyelenggara lomba.",
    "Konsultasikan dengan tenaga kesehatan sebelum mengikuti acuan ini bila Anda memiliki kondisi medis (jantung, ginjal, diabetes, tekanan darah) atau mengonsumsi obat rutin.",
  ];

  const prepChecklist: RacePrepItem[] = [
    {
      window: "H-7 s.d. H-4",
      text: "Kurangi porsi latihan berat sesuai fase Pengurangan Beban Menjelang Lomba dan prioritaskan tidur 7–8 jam setiap malam.",
    },
    {
      window: "H-3 s.d. H-2",
      text: "Tingkatkan asupan karbohidrat dari makanan familiar dalam rentang nyaman (umumnya ~5–8 gram/kg berat badan/hari untuk lomba jarak jauh) tanpa mencoba menu pedas, suplemen baru, atau obat penahan nyeri.",
    },
    {
      window: "H-1",
      text: "Siapkan nomor dada (BIB), sepatu yang sudah teruji, baterai jam tangan 100%, serta periksa daftar perlengkapan wajib penyelenggara.",
    },
    {
      window: "Hari H",
      text: "Makan ringan tinggi karbohidrat 2–3 jam sebelum start, minum sesuai rasa haus tanpa berlebihan, dan mulai terkontrol di fase awal.",
    },
  ];

  const trailGear =
    isTrail || distKm > 42
      ? [
          "Rompi hidrasi atau botol lembut sesuai kapasitas wajib yang ditetapkan penyelenggara",
          "Jaket tahan angin dan hujan sesuai standar keamanan lintasan panitia",
          "Lampu kepala beserta baterai cadangan bila start dini hari atau berisiko melintasi malam",
          "Peluit darurat, selimut termal darurat, dan perlengkapan P3K ringkas",
          "Ponsel terisi penuh dalam kantong tahan air dengan nomor darurat penyelenggara tersimpan",
        ]
      : [];

  // FR-52(d): Trigger altitude adaptation guidance strictly from max_altitude_m >= 2000m (WMS threshold), never from elevationGainM
  const hasAltitudeRisk = maxAltitudeM !== null && maxAltitudeM >= 2_000;

  const altitudeGuidance = hasAltitudeRisk
    ? `Lintasan mencapai Ketinggian Maksimum sekitar ${maxAltitudeM.toLocaleString("id-ID")} mdpl (≥ 2.000 m), tempat tekanan oksigen mulai menurun. Lakukan Adaptasi Ketinggian bertahap bila memungkinkan, jaga intensitas di bawah ambang atas Zona 3 pada tanjakan panjang, dan jangan memaksakan pace aspal.`
    : null;

  const altitudeDangerSigns = hasAltitudeRisk
    ? "Tanda bahaya ketinggian (penyakit ketinggian akut): sakit kepala berat, mual atau muntah, sesak napas saat istirahat, pusing berat, atau kebingungan. Jika gejala ini muncul, segera hentikan pendakian, turun ke ketinggian lebih rendah, dan cari bantuan medis."
    : null;

  return {
    surface: options.surface,
    distanceKmLabel: `${formatKmBound(distKm)} km`,
    estimatedDurationLabel: formatHoursMinutes(durationS),
    paceSourceLabel,
    segments,
    nutrition,
    safetyWarnings,
    prepChecklist,
    trailGear,
    altitudeGuidance,
    altitudeDangerSigns,
    disclaimer:
      "Informasi ini merupakan panduan umum non-medis untuk persiapan latihan dan tidak merekomendasikan suplemen atau obat. Selalu patuhi aturan resmi serta daftar perlengkapan wajib penyelenggara lomba.",
  };
}
