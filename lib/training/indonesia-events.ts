import type { RaceSurface } from "@/types/training";

export interface IndonesiaEventDistanceOption {
  label: string;
  distanceM: number;
  elevationGainM?: number;
}

export const INDONESIA_EVENTS_LAST_VERIFIED = "2026-12-09";

export interface IndonesiaRunningEvent {
  id: string;
  name: string;
  surface: RaceSurface;
  location: string;
  typicalMonth: string;
  distances: ReadonlyArray<IndonesiaEventDistanceOption>;
  maxAltitudeM?: number;
  terrainNote: string;
  lastVerified: string;
}

/**
 * Curated catalog of prominent Indonesian Road & Trail running events.
 * Typical months and categories are grounded for runner convenience;
 * exact race dates are always entered by the user.
 */
const RAW_INDONESIA_RUNNING_EVENTS: ReadonlyArray<
  Omit<IndonesiaRunningEvent, "lastVerified">
> = [
  // === ROAD RUNNING EVENTS ===
  {
    id: "maybank-marathon",
    name: "Maybank Marathon",
    surface: "road",
    location: "Gianyar, Bali",
    typicalMonth: "Agustus",
    distances: [
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
      { label: "Full Marathon (42K)", distanceM: 42_195 },
    ],
    terrainNote:
      "Jalan raya berbukit ringan (rolling hills) khas pedesaan Gianyar dengan cuaca hangat lembap.",
  },
  {
    id: "borobudur-marathon",
    name: "Bank Jateng Borobudur Marathon",
    surface: "road",
    location: "Magelang, Jawa Tengah",
    typicalMonth: "November",
    distances: [
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
      { label: "Full Marathon (42K)", distanceM: 42_195 },
    ],
    terrainNote:
      "Rute pedesaan berbukit di sekitar Candi Borobudur; butuh daya tahan tanjakan ringan di jalan aspal.",
  },
  {
    id: "jakim-jakarta-marathon",
    name: "BTN Jakarta International Marathon",
    surface: "road",
    location: "DKI Jakarta",
    typicalMonth: "Juni",
    distances: [
      { label: "5K", distanceM: 5_000 },
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
      { label: "Full Marathon (42K)", distanceM: 42_195 },
    ],
    terrainNote:
      "Jalan raya datar perkotaan dengan suhu pagi-siang hangat; fokus pada manajemen pace stabil dan hidrasi.",
  },
  {
    id: "jakarta-running-festival",
    name: "Jakarta Running Festival",
    surface: "road",
    location: "GBK, Jakarta Pusat",
    typicalMonth: "Oktober",
    distances: [
      { label: "5K", distanceM: 5_000 },
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
      { label: "Full Marathon (42K)", distanceM: 42_195 },
    ],
    terrainNote:
      "Rute aspal cepat di pusat kota Jakarta; cocok untuk mengejar rekor waktu pribadi.",
  },
  {
    id: "pocari-sweat-run",
    name: "Pocari Sweat Run Indonesia",
    surface: "road",
    location: "Bandung / Seri Nasional",
    typicalMonth: "Juli – September",
    distances: [
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
      { label: "Full Marathon (42K)", distanceM: 42_195 },
    ],
    terrainNote:
      "Jalan raya kota Bandung yang sejuk di pagi hari dengan kontur naik-turun ringan.",
  },
  {
    id: "mandiri-jogja-marathon",
    name: "Mandiri Jogja Marathon",
    surface: "road",
    location: "Yogyakarta",
    typicalMonth: "Juni",
    distances: [
      { label: "5K", distanceM: 5_000 },
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
      { label: "Full Marathon (42K)", distanceM: 42_195 },
    ],
    terrainNote:
      "Rute jalan desa & persawahan Yogyakarta yang relatif datar dengan paparan matahari pagi.",
  },
  {
    id: "makassar-half-marathon",
    name: "Makassar Half Marathon",
    surface: "road",
    location: "Pantai Losari, Makassar",
    typicalMonth: "Mei",
    distances: [
      { label: "5K", distanceM: 5_000 },
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
    ],
    terrainNote:
      "Jalan pesisir datar dengan angin laut dan kelembapan tropis khas Sulawesi Selatan.",
  },
  {
    id: "semarang-10k",
    name: "Semarang 10K",
    surface: "road",
    location: "Semarang, Jawa Tengah",
    typicalMonth: "Desember",
    distances: [{ label: "10K", distanceM: 10_000 }],
    terrainNote:
      "Lomba 10K jalan raya cepat melewati kawasan heritage Kota Lama Semarang.",
  },

  // === TRAIL RUNNING EVENTS ===
  {
    id: "rinjani-100",
    name: "Rinjani 100",
    surface: "trail",
    location: "Gunung Rinjani, Lombok NTB",
    typicalMonth: "Mei",
    distances: [
      { label: "27K", distanceM: 27_000, elevationGainM: 1_600 },
      { label: "36K", distanceM: 36_000, elevationGainM: 2_500 },
      { label: "60K", distanceM: 60_000, elevationGainM: 4_200 },
      { label: "100K", distanceM: 100_000, elevationGainM: 7_500 },
    ],
    maxAltitudeM: 3_000,
    terrainNote:
      "Jalur gunung vulkanik ekstrem berbatu dan berpasir dengan elevasi tinggi.",
  },
  {
    id: "bts-ultra",
    name: "BTS Ultra (Bromo Tengger Semeru)",
    surface: "trail",
    location: "TNBTS, Jawa Timur",
    typicalMonth: "November",
    distances: [
      { label: "8K", distanceM: 8_000, elevationGainM: 350 },
      { label: "30K", distanceM: 30_000, elevationGainM: 1_500 },
      { label: "70K", distanceM: 70_000, elevationGainM: 3_500 },
      { label: "102K", distanceM: 102_000, elevationGainM: 5_200 },
      { label: "170K", distanceM: 170_000, elevationGainM: 8_600 },
    ],
    maxAltitudeM: 2_600,
    terrainNote:
      "Lautan pasir Bromo, savana, dan punggung bukit berangin di ketinggian.",
  },
  {
    id: "siksorogo-lawu-ultra",
    name: "Siksorogo Lawu Ultra",
    surface: "trail",
    location: "Gunung Lawu, Karanganyar",
    typicalMonth: "Desember",
    distances: [
      { label: "15K", distanceM: 15_000, elevationGainM: 900 },
      { label: "30K", distanceM: 30_000, elevationGainM: 1_900 },
      { label: "50K", distanceM: 50_000, elevationGainM: 3_200 },
      { label: "80K", distanceM: 80_000, elevationGainM: 5_100 },
      { label: "120K", distanceM: 120_000, elevationGainM: 7_400 },
    ],
    maxAltitudeM: 2_500,
    terrainNote:
      "Jalur pendakian teknikal hutan tropis, kebun teh Kemuning, dan puncak Gunung Lawu.",
  },
  {
    id: "tahura-trail",
    name: "Tahura Trail Running Race",
    surface: "trail",
    location: "Tahura Djuanda, Bandung",
    typicalMonth: "Januari",
    distances: [
      { label: "10K", distanceM: 10_000, elevationGainM: 450 },
      { label: "21K", distanceM: 21_000, elevationGainM: 1_050 },
      { label: "42K", distanceM: 42_000, elevationGainM: 2_100 },
    ],
    maxAltitudeM: 1_450,
    terrainNote:
      "Jalan setapak hutan konservasi Bandung; ramah pelari road yang mulai masuk ke trail.",
  },
  {
    id: "ctc-night-trail",
    name: "Coast to Coast Night Trail Ultra (CTC)",
    surface: "trail",
    location: "Parangtritis, Yogyakarta",
    typicalMonth: "Februari",
    distances: [
      { label: "15K", distanceM: 15_000, elevationGainM: 400 },
      { label: "25K", distanceM: 25_000, elevationGainM: 700 },
      { label: "50K", distanceM: 50_000, elevationGainM: 1_500 },
      { label: "70K", distanceM: 70_000, elevationGainM: 2_100 },
      { label: "100K", distanceM: 100_000, elevationGainM: 3_000 },
    ],
    maxAltitudeM: 300,
    terrainNote:
      "Trail malam menyusuri bukit pasir pantai selatan, jalan desa, dan tebing karang.",
  },
  {
    id: "merbabu-skyrace",
    name: "Merbabu Skyrace",
    surface: "trail",
    location: "Gunung Merbabu, Kab. Semarang",
    typicalMonth: "Juni",
    distances: [
      { label: "10K", distanceM: 10_000, elevationGainM: 800 },
      { label: "20K (SkyRace)", distanceM: 20_000, elevationGainM: 1_800 },
      { label: "40K (SkyMarathon)", distanceM: 40_000, elevationGainM: 3_400 },
      { label: "50K (SkyUltra)", distanceM: 50_000, elevationGainM: 4_200 },
    ],
    maxAltitudeM: 3_142,
    terrainNote:
      "Tanjakan curam bergaya skyrunning di punggungan gunung dengan turunan panjang yang menguji otot paha.",
  },
  {
    id: "dieng-caldera-race",
    name: "Dieng Caldera Race",
    surface: "trail",
    location: "Dataran Tinggi Dieng, Wonosobo",
    typicalMonth: "Juni",
    distances: [
      { label: "10K", distanceM: 10_000, elevationGainM: 500 },
      { label: "25K", distanceM: 25_000, elevationGainM: 1_300 },
      { label: "45K", distanceM: 45_000, elevationGainM: 2_400 },
      { label: "85K", distanceM: 85_000, elevationGainM: 4_500 },
    ],
    maxAltitudeM: 2_565,
    terrainNote:
      "Perkebunan teh dan kaldera Dieng di ketinggian 2.000+ mdpl dengan udara dingin.",
  },
  {
    id: "mantra-summits",
    name: "Mantra Summits Challenge",
    surface: "trail",
    location: "Arjuno-Welirang, Jawa Timur",
    typicalMonth: "Juli",
    distances: [
      { label: "15K", distanceM: 15_000, elevationGainM: 950 },
      { label: "38K", distanceM: 38_000, elevationGainM: 2_500 },
      { label: "68K", distanceM: 68_000, elevationGainM: 4_400 },
      { label: "116K", distanceM: 116_000, elevationGainM: 7_200 },
    ],
    maxAltitudeM: 3_339,
    terrainNote:
      "Mountain trail murni menembus puncak gunung berbatu dan hutan lumut.",
  },
  {
    id: "mesastila-100",
    name: "MesaStila 100",
    surface: "trail",
    location: "Magelang, Jawa Tengah",
    typicalMonth: "Oktober",
    distances: [
      { label: "21K", distanceM: 21_000, elevationGainM: 1_400 },
      { label: "42K", distanceM: 42_000, elevationGainM: 2_800 },
      { label: "65K", distanceM: 65_000, elevationGainM: 4_200 },
      { label: "100K", distanceM: 100_000, elevationGainM: 6_500 },
    ],
    maxAltitudeM: 1_950,
    terrainNote:
      "Lintasan curam melintasi beberapa gunung vulkanik Jawa Tengah dengan tanjakan bertubi-tubi.",
  },
  {
    id: "btr-ultra",
    name: "BTR Ultra (Bali Trail Running)",
    surface: "trail",
    location: "Kintamani, Bali",
    typicalMonth: "Mei",
    distances: [
      { label: "7K", distanceM: 7_000, elevationGainM: 350 },
      { label: "18K", distanceM: 18_000, elevationGainM: 1_000 },
      { label: "30K", distanceM: 30_000, elevationGainM: 1_700 },
      { label: "60K", distanceM: 60_000, elevationGainM: 3_400 },
      { label: "100K", distanceM: 100_000, elevationGainM: 5_200 },
    ],
    maxAltitudeM: 1_717,
    terrainNote:
      "Jalur kaldera dan pasir vulkanik Gunung Batur dengan kombinasi panas siang dan tanjakan berpasir.",
  },
  {
    id: "trail-of-the-kings",
    name: "Trail of The Kings by UTMB",
    surface: "trail",
    location: "Danau Toba, Sumatra Utara",
    typicalMonth: "Mei",
    distances: [
      { label: "10K", distanceM: 10_000, elevationGainM: 450 },
      { label: "28K", distanceM: 28_000, elevationGainM: 1_400 },
      { label: "60K", distanceM: 60_000, elevationGainM: 2_900 },
      { label: "100K", distanceM: 100_000, elevationGainM: 4_800 },
    ],
    maxAltitudeM: 1_980,
    terrainNote:
      "Perbukitan kaldera Danau Toba dengan singletrack terbuka, angin punggungan, dan desa adat Batak.",
  },
];

export const INDONESIA_RUNNING_EVENTS: ReadonlyArray<IndonesiaRunningEvent> =
  RAW_INDONESIA_RUNNING_EVENTS.map((ev) => ({
    ...ev,
    lastVerified: INDONESIA_EVENTS_LAST_VERIFIED,
  }));

export function getIndonesianEventsBySurface(
  surface: RaceSurface,
): IndonesiaRunningEvent[] {
  return INDONESIA_RUNNING_EVENTS.filter((ev) => ev.surface === surface);
}

export function findIndonesianEventById(
  id: string | undefined | null,
): IndonesiaRunningEvent | undefined {
  if (!id) return undefined;
  return INDONESIA_RUNNING_EVENTS.find((ev) => ev.id === id);
}
