import type { RaceSurface } from "@/types/training";

export type IndonesiaEventDateStatus = "confirmed" | "estimated" | "tbd";

export interface IndonesiaEventDistanceOption {
  label: string;
  distanceM: number;
  elevationGainM?: number;
  /** Specific category race day (ISO YYYY-MM-DD) when multi-day event assigns categories to different days */
  raceDate?: string;
}

export const INDONESIA_EVENTS_LAST_VERIFIED = "2026-12-10";

export interface IndonesiaRunningEvent {
  id: string;
  name: string;
  surface: RaceSurface;
  location: string;
  typicalMonth: string;
  /** Primary upcoming edition race date (YYYY-MM-DD) or null if organizer has not released it yet */
  nextRaceDate: string | null;
  /** Optional weekend end date (YYYY-MM-DD) for multi-day events */
  nextRaceDateEnd?: string | null;
  dateStatus: IndonesiaEventDateStatus;
  nextEditionNote: string;
  officialUrl: string;
  distances: ReadonlyArray<IndonesiaEventDistanceOption>;
  maxAltitudeM?: number;
  terrainNote: string;
  lastVerified: string;
}

/**
 * Curated catalog of prominent Indonesian Road & Trail running events,
 * verified against official organizer websites & schedules as of 2026-12-10.
 * Category distances, elevation gains, and upcoming official dates update from source.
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
    nextRaceDate: null,
    dateStatus: "tbd",
    nextEditionNote:
      "Jadwal resmi edisi 2027 belum diumumkan Maybank (diperkirakan Agustus 2027; rilis detail awal 2027).",
    officialUrl: "https://www.maybankmarathon.com/",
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
    nextRaceDate: "2027-11-14",
    dateStatus: "confirmed",
    nextEditionNote:
      "Edisi 2027 terjadwal Minggu, 14 November 2027 di Kompleks Taman Lumbini, Candi Borobudur.",
    officialUrl: "https://borobudurmarathon.com/",
    distances: [
      { label: "10K", distanceM: 10_000, raceDate: "2027-11-14" },
      {
        label: "Half Marathon (21K)",
        distanceM: 21_097,
        raceDate: "2027-11-14",
      },
      {
        label: "Full Marathon (42K)",
        distanceM: 42_195,
        raceDate: "2027-11-14",
      },
    ],
    terrainNote:
      "Rute pedesaan berbukit di sekitar Candi Borobudur; butuh daya tahan tanjakan ringan di jalan aspal.",
  },
  {
    id: "jakim-jakarta-marathon",
    name: "BTN Jakarta International Marathon",
    surface: "road",
    location: "DKI Jakarta (Monas – GBK)",
    typicalMonth: "Juni",
    nextRaceDate: "2027-06-13",
    nextRaceDateEnd: "2027-06-13",
    dateStatus: "confirmed",
    nextEditionNote:
      "JAKIM 2027 terjadwal 12 Juni (5K & 10K) dan 13 Juni 2027 (Half Marathon & Marathon).",
    officialUrl: "https://www.jakartamarathon.com/",
    distances: [
      { label: "5K", distanceM: 5_000, raceDate: "2027-06-12" },
      { label: "10K", distanceM: 10_000, raceDate: "2027-06-12" },
      {
        label: "Half Marathon (21K)",
        distanceM: 21_097,
        raceDate: "2027-06-13",
      },
      {
        label: "Full Marathon (42K)",
        distanceM: 42_195,
        raceDate: "2027-06-13",
      },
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
    nextRaceDate: "2027-10-24",
    dateStatus: "confirmed",
    nextEditionNote:
      "Rangkaian resmi Jakarta Running Festival 2027 dijadwalkan 21–24 Oktober 2027 di kompleks GBK.",
    officialUrl: "https://jakartarunningfestival.id/",
    distances: [
      { label: "5K", distanceM: 5_000, raceDate: "2027-10-23" },
      { label: "10K", distanceM: 10_000, raceDate: "2027-10-23" },
      {
        label: "Half Marathon (21K)",
        distanceM: 21_097,
        raceDate: "2027-10-24",
      },
      {
        label: "Full Marathon (42K)",
        distanceM: 42_195,
        raceDate: "2027-10-24",
      },
    ],
    terrainNote:
      "Rute aspal cepat di pusat kota Jakarta; cocok untuk mengejar rekor waktu pribadi.",
  },
  {
    id: "pocari-sweat-run",
    name: "Pocari Sweat Run Indonesia",
    surface: "road",
    location: "Lombok / Bandung",
    typicalMonth: "Juli – September",
    nextRaceDate: null,
    dateStatus: "tbd",
    nextEditionNote:
      "Jadwal resmi seri Indonesia 2027 (Lombok/Bandung) menunggu pengumuman penyelenggara.",
    officialUrl: "https://www.pocarisweat.id/",
    distances: [
      { label: "10K", distanceM: 10_000 },
      { label: "Half Marathon (21K)", distanceM: 21_097 },
      { label: "Full Marathon (42K)", distanceM: 42_195 },
    ],
    terrainNote:
      "Jalan raya sirkuit Mandalika maupun kota Bandung dengan kombinasi panas siang atau tanjakan ringan.",
  },
  {
    id: "mandiri-jogja-marathon",
    name: "Mandiri Jogja Marathon",
    surface: "road",
    location: "Candi Prambanan, Yogyakarta",
    typicalMonth: "Juni",
    nextRaceDate: "2027-06-20",
    dateStatus: "estimated",
    nextEditionNote:
      "Tercatat di kalender AIMS pada Minggu, 20 Juni 2027; menunggu pembukaan pendaftaran resmi.",
    officialUrl: "https://mandirimarathon.co.id/",
    distances: [
      { label: "5K", distanceM: 5_000, raceDate: "2027-06-20" },
      { label: "10K", distanceM: 10_000, raceDate: "2027-06-20" },
      {
        label: "Half Marathon (21K)",
        distanceM: 21_097,
        raceDate: "2027-06-20",
      },
      {
        label: "Full Marathon (42K)",
        distanceM: 42_195,
        raceDate: "2027-06-20",
      },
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
    nextRaceDate: "2027-05-30",
    nextRaceDateEnd: "2027-05-30",
    dateStatus: "confirmed",
    nextEditionNote:
      "Makassar Half Marathon 2027 resmi 28–30 Mei 2027 (29 Mei: 10K, 30 Mei: Half Marathon).",
    officialUrl: "https://makassarhalfmarathon.id/",
    distances: [
      { label: "10K", distanceM: 10_000, raceDate: "2027-05-29" },
      {
        label: "Half Marathon (21K)",
        distanceM: 21_097,
        raceDate: "2027-05-30",
      },
    ],
    terrainNote:
      "Jalan pesisir datar dengan angin laut dan kelembapan tropis khas Sulawesi Selatan.",
  },
  {
    id: "semarang-10k",
    name: "Semarang 10K",
    surface: "road",
    location: "Balai Kota Semarang, Jawa Tengah",
    typicalMonth: "Desember",
    nextRaceDate: null,
    dateStatus: "tbd",
    nextEditionNote:
      "Edisi 2026 berlangsung 13 Desember 2026; tanggal resmi edisi Desember 2027 belum dirilis.",
    officialUrl: "https://semarang10k.com/",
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
    nextRaceDate: "2027-05-08",
    nextRaceDateEnd: "2027-05-09",
    dateStatus: "confirmed",
    nextEditionNote:
      "Rinjani 100 edisi 2027 resmi digelar 7–9 Mei 2027 di Taman Nasional Gunung Rinjani.",
    officialUrl: "https://rinjani100.com/",
    distances: [
      {
        label: "12K",
        distanceM: 12_000,
        elevationGainM: 650,
        raceDate: "2027-05-09",
      },
      {
        label: "27K",
        distanceM: 27_000,
        elevationGainM: 1_600,
        raceDate: "2027-05-09",
      },
      {
        label: "36K",
        distanceM: 36_000,
        elevationGainM: 2_500,
        raceDate: "2027-05-09",
      },
      {
        label: "60K",
        distanceM: 60_000,
        elevationGainM: 4_200,
        raceDate: "2027-05-08",
      },
      {
        label: "100K",
        distanceM: 100_000,
        elevationGainM: 7_500,
        raceDate: "2027-05-08",
      },
      {
        label: "162K",
        distanceM: 162_000,
        elevationGainM: 15_064,
        raceDate: "2027-05-07",
      },
    ],
    maxAltitudeM: 3_000,
    terrainNote:
      "Jalur gunung vulkanik ekstrem berbatu dan berpasir dengan elevasi tinggi.",
  },
  {
    id: "bts-ultra",
    name: "BTS100 Ultra (Bromo Tengger Semeru)",
    surface: "trail",
    location: "TNBTS, Jawa Timur",
    typicalMonth: "November",
    nextRaceDate: "2027-11-06",
    nextRaceDateEnd: "2027-11-07",
    dateStatus: "confirmed",
    nextEditionNote:
      "BTS100 Ultra 2027 resmi dijadwalkan 6–7 November 2027 (RPC mulai 4–5 November 2027).",
    officialUrl: "https://btsultra.com/",
    distances: [
      {
        label: "8K",
        distanceM: 8_000,
        elevationGainM: 373,
        raceDate: "2027-11-07",
      },
      {
        label: "18K",
        distanceM: 18_000,
        elevationGainM: 555,
        raceDate: "2027-11-07",
      },
      {
        label: "35K",
        distanceM: 35_000,
        elevationGainM: 1_305,
        raceDate: "2027-11-07",
      },
      {
        label: "70K",
        distanceM: 70_000,
        elevationGainM: 2_960,
        raceDate: "2027-11-06",
      },
      {
        label: "100K",
        distanceM: 100_000,
        elevationGainM: 4_187,
        raceDate: "2027-11-06",
      },
      {
        label: "170K",
        distanceM: 170_000,
        elevationGainM: 7_439,
        raceDate: "2027-11-06",
      },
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
    nextRaceDate: null,
    dateStatus: "tbd",
    nextEditionNote:
      "Edisi 2026 berlangsung 4–6 Desember 2026; tanggal resmi edisi Desember 2027 belum dirilis.",
    officialUrl: "https://siksorogo.id/",
    distances: [
      { label: "7K", distanceM: 7_000, elevationGainM: 400 },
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
    nextRaceDate: "2027-01-31",
    nextRaceDateEnd: "2027-01-31",
    dateStatus: "confirmed",
    nextEditionNote:
      "Tahura 2027 (edisi ke-12): 30 Januari (10K & 42K) dan 31 Januari 2027 (6K, 17K & 25K).",
    officialUrl: "https://trailruntahura.com/",
    distances: [
      {
        label: "6K (Family)",
        distanceM: 6_000,
        elevationGainM: 152,
        raceDate: "2027-01-31",
      },
      {
        label: "10K (Speed)",
        distanceM: 10_000,
        elevationGainM: 450,
        raceDate: "2027-01-30",
      },
      {
        label: "17K (Explorer)",
        distanceM: 17_000,
        elevationGainM: 810,
        raceDate: "2027-01-31",
      },
      {
        label: "25K (Challenge)",
        distanceM: 25_000,
        elevationGainM: 1_030,
        raceDate: "2027-01-31",
      },
      {
        label: "42K (Ultimate)",
        distanceM: 42_000,
        elevationGainM: 2_015,
        raceDate: "2027-01-30",
      },
    ],
    maxAltitudeM: 1_450,
    terrainNote:
      "Jalan setapak hutan konservasi Bandung; ramah pelari road yang mulai masuk ke trail.",
  },
  {
    id: "ctc-night-trail",
    name: "Coast to Coast Night Trail Ultra (CTC)",
    surface: "trail",
    location: "Pantai Depok, Bantul, Yogyakarta",
    typicalMonth: "Februari",
    nextRaceDate: "2027-02-07",
    nextRaceDateEnd: "2027-02-07",
    dateStatus: "confirmed",
    nextEditionNote:
      "CTC #11 resmi 5–7 Februari 2027 (6 Feb: 55K/80K/100K; 7 Feb: 7K/18K/35K).",
    officialUrl: "https://ctcultra.com/",
    distances: [
      {
        label: "7K",
        distanceM: 7_100,
        elevationGainM: 23,
        raceDate: "2027-02-07",
      },
      {
        label: "18K",
        distanceM: 17_200,
        elevationGainM: 345,
        raceDate: "2027-02-07",
      },
      {
        label: "35K",
        distanceM: 35_200,
        elevationGainM: 1_295,
        raceDate: "2027-02-07",
      },
      {
        label: "55K",
        distanceM: 54_740,
        elevationGainM: 1_848,
        raceDate: "2027-02-06",
      },
      {
        label: "80K",
        distanceM: 80_970,
        elevationGainM: 2_678,
        raceDate: "2027-02-06",
      },
      {
        label: "100K",
        distanceM: 102_500,
        elevationGainM: 3_318,
        raceDate: "2027-02-06",
      },
    ],
    maxAltitudeM: 300,
    terrainNote:
      "Trail malam menyusuri gumuk pasir pantai selatan, jalan desa, dan perbukitan Parangtritis.",
  },
  {
    id: "merbabu-skyrace",
    name: "Merbabu SkyRace",
    surface: "trail",
    location: "Gunung Merbabu, Kab. Semarang",
    typicalMonth: "Juni",
    nextRaceDate: "2027-06-05",
    nextRaceDateEnd: "2027-06-06",
    dateStatus: "confirmed",
    nextEditionNote:
      "Merbabu SkyRace 2027 resmi 5–6 Juni 2027 (5 Juni: 20K/40K/50K; 6 Juni: 5K/10K).",
    officialUrl: "https://merbabu-skyrace.com/",
    distances: [
      {
        label: "5K",
        distanceM: 5_000,
        elevationGainM: 383,
        raceDate: "2027-06-06",
      },
      {
        label: "10K",
        distanceM: 10_000,
        elevationGainM: 1_306,
        raceDate: "2027-06-06",
      },
      {
        label: "20K (SkyRace)",
        distanceM: 20_000,
        elevationGainM: 2_290,
        raceDate: "2027-06-05",
      },
      {
        label: "40K (SkyMarathon)",
        distanceM: 40_000,
        elevationGainM: 5_112,
        raceDate: "2027-06-05",
      },
      {
        label: "50K (SkyUltra)",
        distanceM: 50_000,
        elevationGainM: 6_118,
        raceDate: "2027-06-05",
      },
    ],
    maxAltitudeM: 3_145,
    terrainNote:
      "Tanjakan curam bergaya skyrunning di punggungan gunung dengan turunan panjang yang menguji otot paha.",
  },
  {
    id: "dieng-caldera-race",
    name: "Dieng Caldera Race",
    surface: "trail",
    location: "Dataran Tinggi Dieng, Wonosobo",
    typicalMonth: "Juni",
    nextRaceDate: "2027-06-19",
    nextRaceDateEnd: "2027-06-20",
    dateStatus: "confirmed",
    nextEditionNote:
      "Dieng Caldera Race 2027 resmi 19–20 Juni 2027 (19 Juni: 25K/45K/85K; 20 Juni: 5K/15K).",
    officialUrl: "https://diengcalderarace.com/",
    distances: [
      {
        label: "5K",
        distanceM: 5_000,
        elevationGainM: 285,
        raceDate: "2027-06-20",
      },
      {
        label: "15K",
        distanceM: 15_000,
        elevationGainM: 1_045,
        raceDate: "2027-06-20",
      },
      {
        label: "25K",
        distanceM: 25_000,
        elevationGainM: 1_300,
        raceDate: "2027-06-19",
      },
      {
        label: "45K",
        distanceM: 45_000,
        elevationGainM: 3_114,
        raceDate: "2027-06-19",
      },
      {
        label: "85K",
        distanceM: 85_000,
        elevationGainM: 4_500,
        raceDate: "2027-06-19",
      },
    ],
    maxAltitudeM: 2_565,
    terrainNote:
      "Perkebunan teh dan kaldera Dieng di ketinggian 2.000+ mdpl dengan udara dingin.",
  },
  {
    id: "mantra-summits",
    name: "Mantra Summits Challenge (Mantra116)",
    surface: "trail",
    location: "Arjuno-Welirang, Jawa Timur",
    typicalMonth: "Juli",
    nextRaceDate: "2027-07-03",
    nextRaceDateEnd: "2027-07-04",
    dateStatus: "confirmed",
    nextEditionNote:
      "Mantra116 edisi 2027 dijadwalkan 2–4 Juli 2027 di kawasan Gunung Arjuno-Welirang.",
    officialUrl: "https://mantra116.id/",
    distances: [
      {
        label: "10K",
        distanceM: 10_000,
        elevationGainM: 700,
        raceDate: "2027-07-03",
      },
      {
        label: "17K",
        distanceM: 17_000,
        elevationGainM: 1_000,
        raceDate: "2027-07-03",
      },
      {
        label: "34K",
        distanceM: 34_000,
        elevationGainM: 3_050,
        raceDate: "2027-07-03",
      },
      {
        label: "68K",
        distanceM: 68_000,
        elevationGainM: 4_889,
        raceDate: "2027-07-03",
      },
      {
        label: "116K",
        distanceM: 116_000,
        elevationGainM: 7_400,
        raceDate: "2027-07-03",
      },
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
    nextRaceDate: "2027-10-03",
    dateStatus: "estimated",
    nextEditionNote:
      "Edisi 2026 ditiadakan; jadwal 2027 tercatat estimasi awal 3 Oktober 2027 (cek pembaruan panitia).",
    officialUrl: "https://mesastila100.com/",
    distances: [
      {
        label: "12K",
        distanceM: 12_000,
        elevationGainM: 650,
        raceDate: "2027-10-03",
      },
      {
        label: "25K",
        distanceM: 25_000,
        elevationGainM: 1_350,
        raceDate: "2027-10-03",
      },
      {
        label: "50K",
        distanceM: 50_000,
        elevationGainM: 2_960,
        raceDate: "2027-10-03",
      },
      {
        label: "75K",
        distanceM: 75_000,
        elevationGainM: 6_120,
        raceDate: "2027-10-03",
      },
      {
        label: "120K",
        distanceM: 120_000,
        elevationGainM: 10_340,
        raceDate: "2027-10-03",
      },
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
    nextRaceDate: "2027-05-22",
    nextRaceDateEnd: "2027-05-23",
    dateStatus: "confirmed",
    nextEditionNote:
      "MyBCA BTR Ultra 2027 resmi dijadwalkan 20–23 Mei 2027 di kawasan Gunung Batur, Kintamani.",
    officialUrl: "https://balitrailrunning.com/",
    distances: [
      {
        label: "7K",
        distanceM: 6_530,
        elevationGainM: 257,
        raceDate: "2027-05-23",
      },
      {
        label: "18K",
        distanceM: 18_710,
        elevationGainM: 880,
        raceDate: "2027-05-23",
      },
      {
        label: "30K",
        distanceM: 28_910,
        elevationGainM: 1_205,
        raceDate: "2027-05-22",
      },
      {
        label: "60K",
        distanceM: 61_300,
        elevationGainM: 3_819,
        raceDate: "2027-05-22",
      },
      {
        label: "100K",
        distanceM: 106_200,
        elevationGainM: 7_244,
        raceDate: "2027-05-22",
      },
    ],
    maxAltitudeM: 1_717,
    terrainNote:
      "Jalur kaldera dan pasir vulkanik Gunung Batur dengan kombinasi panas siang dan tanjakan berpasir.",
  },
  {
    id: "trail-of-the-kings",
    name: "Trail of The Kings by UTMB",
    surface: "trail",
    location: "Pulau Samosir, Danau Toba",
    typicalMonth: "Juni",
    nextRaceDate: "2027-06-12",
    nextRaceDateEnd: "2027-06-13",
    dateStatus: "confirmed",
    nextEditionNote:
      "Resmi masuk kalender UTMB World Series pada 11–13 Juni 2027 (lomba utama 12 Juni 2027).",
    officialUrl: "https://laketoba.utmb.world/",
    distances: [
      {
        label: "17K (Legacy Dash)",
        distanceM: 17_000,
        elevationGainM: 650,
        raceDate: "2027-06-12",
      },
      {
        label: "25K (King's Ascent)",
        distanceM: 25_000,
        elevationGainM: 1_302,
        raceDate: "2027-06-12",
      },
      {
        label: "60K (Ultimate Expedition)",
        distanceM: 60_000,
        elevationGainM: 3_348,
        raceDate: "2027-06-12",
      },
      {
        label: "100K (Caldera Crown)",
        distanceM: 100_000,
        elevationGainM: 4_506,
        raceDate: "2027-06-12",
      },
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

export function findIndonesianEventByName(
  name: string | undefined | null,
): IndonesiaRunningEvent | undefined {
  if (!name) return undefined;
  const normalized = name.trim().toLowerCase();
  if (!normalized) return undefined;
  return INDONESIA_RUNNING_EVENTS.find(
    (ev) => ev.name.trim().toLowerCase() === normalized,
  );
}

/**
 * Resolves the upcoming official/estimated race date for an event (and optional category).
 * Returns null when the organizer has not published a future date or when the date
 * falls before minDateIso.
 */
export function resolveIndonesianEventRaceDate(
  event: IndonesiaRunningEvent,
  distanceM?: number,
  minDateIso?: string,
): { raceDate: string | null; status: IndonesiaEventDateStatus } {
  const matchedOption =
    typeof distanceM === "number"
      ? event.distances.find((d) => Math.abs(d.distanceM - distanceM) <= 600)
      : undefined;
  const candidate = matchedOption?.raceDate ?? event.nextRaceDate;

  if (!candidate || (minDateIso && candidate < minDateIso)) {
    return { raceDate: null, status: "tbd" };
  }

  return { raceDate: candidate, status: event.dateStatus };
}
