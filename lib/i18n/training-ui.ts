import type {
  FeelingRating,
  SessionStatus,
  SessionType,
  TrainingPhase,
} from "@/types/training";

export type ZoneStyleVariant =
  "easy" | "steady" | "tempo" | "hard" | "strength" | "mobility" | "rest";

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  easy: "Lari Santai",
  long_run: "Long Run",
  tempo: "Lari Tempo",
  interval: "Lari Cepat",
  hill_strides: "Strides / Tanjakan",
  recovery: "Lari Pemulihan",
  race: "Hari Lomba",
  cross_training: "Latihan Silang",
  strength: "Kekuatan",
  mobility: "Mobilitas",
  rest: "Istirahat",
};

export const SESSION_TYPE_SHORT_LABELS: Record<SessionType, string> = {
  easy: "Santai",
  long_run: "Long",
  tempo: "Tempo",
  interval: "Cepat",
  hill_strides: "Strides",
  recovery: "Pulih",
  race: "Lomba",
  cross_training: "Silang",
  strength: "Otot",
  mobility: "Lentur",
  rest: "Libur",
};

export const SESSION_TYPE_ZONE_VARIANT: Record<SessionType, ZoneStyleVariant> =
  {
    easy: "easy",
    recovery: "easy",
    long_run: "steady",
    cross_training: "steady",
    tempo: "tempo",
    hill_strides: "tempo",
    interval: "hard",
    race: "hard",
    strength: "strength",
    mobility: "mobility",
    rest: "rest",
  };

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  scheduled: "Terjadwal",
  completed: "Selesai",
  skipped: "Terlewat",
  moved: "Dipindah",
};

export const PHASE_LABELS: Record<TrainingPhase, string> = {
  base: "Adaptasi Dasar",
  build: "Peningkatan",
  peak: "Puncak Latihan",
  taper: "Pemulihan Lomba",
};

export const FEELING_OPTIONS: ReadonlyArray<{
  value: FeelingRating;
  label: string;
  hint: string;
}> = [
  { value: "great", label: "Segar Banget", hint: "Kaki ringan dan napas lega" },
  { value: "good", label: "Nyaman", hint: "Ritme pas sesuai rencana" },
  { value: "okay", label: "Lumayan", hint: "Butuh fokus ekstra di akhir" },
  { value: "tired", label: "Lelah", hint: "Terasa lebih berat dari biasa" },
  {
    value: "pain",
    label: "Ada Nyeri",
    hint: "Nyeri tajam atau tidak nyaman di sendi/otot",
  },
];

export const TRAINING_UI_COPY = {
  today: {
    pageTitle: "Hari Ini",
    emptyTitle: "Belum ada rencana aktif",
    emptyBody:
      "Atur target jarak dan jadwalmu dalam 2 menit agar Cadenza bisa menyusun program latihan yang aman.",
    emptyCta: "Buat Rencana Lari",
    restDayTitle: "Rest Day",
    restDayBadge: "PEMULIHAN",
    restDayBody:
      "Istirahat itu bagian dari latihan. Beneran. Tubuhmu sedang menyerap adaptasi sesi kemarin.",
    restDayTips: [
      "Hidrasi cukup dan tidur berkualitas malam ini.",
      "Jalan santai 10–15 menit atau peregangan ringan bila kaki terasa kaku.",
    ],
    heroCta: "Gas, lihat sesi",
    heroCompletedCta: "Lihat ringkasan sesi",
    streakLabel: "Streak Aman",
    streakUnit: "minggu",
    consistencyTitle: "Konsistensi Sesi",
    coachTitle: "Catatan Coach",
    weekStripTitle: "Ritme 7 Hari",
    weekVolumeTitle: "Progres Minggu Ini",
    syncHint:
      "Beres lari? Sambungkan Garmin atau COROS gratis via Intervals.icu atau unggah file latihan di Profil.",
    onboardingSuccessToast: "Rencana kamu siap! Fokus satu sesi dulu hari ini.",
  },
  plan: {
    pageTitle: "Rencana",
    viewWeek: "Minggu",
    viewMonth: "Bulan",
    prevLabel: "Sebelumnya",
    nextLabel: "Berikutnya",
    raceCountdown: (days: number) =>
      days === 0
        ? "Hari Lomba!"
        : days > 0
          ? `${days} hari lagi`
          : "Blok latihan aktif",
    weekLabel: (index: number) => `Minggu ${index}`,
    cutbackBadge: "Minggu Pemulihan",
    targetVolumeLabel: (completedKm: number, targetKm: number) =>
      `${formatKmId(completedKm)} / ${formatKmId(targetKm)} km`,
    emptyDay: "Tidak ada jadwal di tanggal ini.",
    selectDayPrompt: "Pilih tanggal di kalender untuk melihat detail sesinya.",
  },
  detail: {
    backToPlan: "Kembali ke Rencana",
    whyTitle: "Kenapa sesi ini?",
    intensityTitle: "Profil Intensitas",
    stepsTitle: "Struktur Sesi",
    paceTargetLabel: "Target Pace",
    rpeTargetLabel: "Skala Usaha",
    watchSyncNote:
      "Beres lari dengan Garmin, COROS, atau Apple Watch? Impor file .fit/.gpx/.tcx atau sambungkan Strava di Profil agar data otomatis cocok ke sesi ini.",
    markComplete: "Tandai selesai",
    alreadyCompleted: "Sesi selesai",
    manualLogBtn: "Log manual",
    moveBtn: "Pindah hari",
    swapBtn: "Tukar sesi",
    skipBtn: "Lewati sesi",
    painWarning:
      "Kalau nyerinya bukan pegal biasa, stop dulu sesi berikutnya dan konsultasikan ke tenaga kesehatan.",
    skipSheetTitle: "Lewati sesi ini?",
    skipSheetDesc:
      "Nggak apa-apa skip, minggu ini tetap aman. Cadenza tidak akan menggandakan jarak sesi ini ke hari lain.",
    skipConfirm: "Ya, lewati sesi ini",
    moveSheetTitle: "Pindah ke tanggal lain",
    moveSheetDesc:
      "Tanggal tujuan tetap dicek oleh 12 aturan keselamatan (termasuk jarak antar sesi keras).",
    moveConfirm: "Simpan tanggal baru",
    swapSheetTitle: "Tukar jadwal dengan sesi lain",
    swapSheetDesc:
      "Pilih sesi untuk bertukar hari. Sistem memastikan susunan tetap aman.",
    swapEmpty: "Tidak ada sesi lain di minggu sekitar untuk ditukar.",
    logSheetTitle: "Catat hasil sesi manual",
    logConfirm: "Simpan catatan sesi",
    savedBanner: "Catatan sesi tersimpan.",
    movedBanner: "Jadwal sesi berhasil diperbarui.",
    skippedBanner: "Sesi ditandai terlewat tanpa menambah beban hari lain.",
    swappedBanner: "Dua sesi berhasil bertukar jadwal.",
  },
} as const;

export const DAY_SHORT_MON_FIRST = [
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
  "Min",
] as const;

const DAY_SHORT_SUN_FIRST = [
  "Min",
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
] as const;

const DAY_FULL_SUN_FIRST = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export function getShortDayLabelId(dayOfWeek: number): string {
  return DAY_SHORT_SUN_FIRST[((dayOfWeek % 7) + 7) % 7];
}

export function getFullDayLabelId(dayOfWeek: number): string {
  return DAY_FULL_SUN_FIRST[((dayOfWeek % 7) + 7) % 7];
}

export function formatIsoDateShortId(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const [, month, day] = parts;
  const monthName = MONTH_NAMES_ID[(month - 1) % 12] ?? "";
  return `${day} ${monthName.slice(0, 3)}`;
}

export function formatIsoDateLongId(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3) return isoDate;
  const [, month, day] = parts;
  const monthName = MONTH_NAMES_ID[(month - 1) % 12] ?? "";
  return `${day} ${monthName}`;
}

export function formatMonthYearId(year: number, monthIndex0: number): string {
  const name = MONTH_NAMES_ID[((monthIndex0 % 12) + 12) % 12] ?? "";
  return `${name} ${year}`;
}

export function formatKmId(km: number): string {
  const rounded = Math.round(km * 10) / 10;
  return rounded.toFixed(1).replace(".", ",");
}

export function formatMetersAsKmId(meters: number | null | undefined): string {
  if (!meters || meters <= 0) return "0 km";
  const km = meters / 1000;
  return Number.isInteger(km) ? `${km} km` : `${formatKmId(km)} km`;
}

export function formatDurationMinutesId(
  seconds: number | null | undefined,
): string {
  if (!seconds || seconds <= 0) return "0 menit";
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} menit`;
  const h = Math.floor(mins / 60);
  const remM = mins % 60;
  return remM === 0 ? `${h} jam` : `${h} jam ${remM} menit`;
}

export function formatPaceWindowId(
  fastSecPerKm: number | null | undefined,
  slowSecPerKm: number | null | undefined,
): string {
  if (!fastSecPerKm && !slowSecPerKm) return "Sesuai Skala Usaha";
  const formatOne = (sec: number) => {
    const safe = Math.max(120, Math.round(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };
  if (fastSecPerKm && slowSecPerKm && fastSecPerKm !== slowSecPerKm) {
    return `${formatOne(fastSecPerKm)}–${formatOne(slowSecPerKm)} /km`;
  }
  return `${formatOne(fastSecPerKm ?? slowSecPerKm ?? 360)} /km`;
}
