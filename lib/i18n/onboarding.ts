export const ONBOARDING_COPY = {
  header: {
    brand: "CADENZA",
    stepLabel: (current: number, total: number) =>
      `Langkah ${current} dari ${total}`,
    backToToday: "Nanti dulu",
  },
  steps: [
    {
      id: "goal",
      shortLabel: "Target",
      title: "Mau kejar target apa?",
      subtitle:
        "Pilih jarak tujuanmu dulu. Belum ada lomba? Tidak masalah, pilih blok latihan terstruktur.",
    },
    {
      id: "fitness",
      shortLabel: "Level",
      title: "Posisi start kamu sekarang",
      subtitle:
        "Biar volume dan pace awal tidak bikin kaget. Jujur saja soal kondisi 4 minggu terakhir.",
    },
    {
      id: "schedule",
      shortLabel: "Jadwal",
      title: "Hari apa saja kamu bisa lari?",
      subtitle:
        "Tandai hari kosong dan hari wajib libur. Rencana mengikuti kalendermu, bukan sebaliknya.",
    },
    {
      id: "prefs",
      shortLabel: "Ritme",
      title: "Atur ritme & cek kesiapan",
      subtitle:
        "Pilih intensitas latihan pendukung dan jawab screening kesehatan singkat sebelum gas.",
    },
    {
      id: "summary",
      shortLabel: "Ringkasan",
      title: "Rencana kamu siap",
      subtitle:
        "Cek ringkasan program yang sudah divalidasi oleh 12 aturan keselamatan Cadenza.",
    },
  ],
  goal: {
    surfaceTitle: "Medan lomba utama",
    surfaceModes: {
      road: {
        label: "Road (Jalan Raya)",
        desc: "Aspal atau lintasan datar seperti Maraton & 10K kota.",
      },
      trail: {
        label: "Trail (Lintas Alam)",
        desc: "Jalur gunung, tanjakan/turunan curam, dan Lari Berbasis Waktu.",
      },
    },
    eventCatalogLabel: "Pilih event populer Indonesia (opsional)",
    eventCatalogPlaceholder: "Cari atau pilih event lari...",
    eventCatalogCustomOption: "Event Custom / Belum Terdaftar / Target Pribadi",
    customEventNameLabel: "Nama lomba / event custom (opsional)",
    customEventNamePlaceholder: "Mis. Lomba Lari Komunitas / Race Lokal 10K",
    customEventHint:
      "Untuk race yang belum ada di daftar event populer, tulis namanya di sini lalu atur jarak dan tanggal lombanya sendiri di bawah.",
    elevationGainLabel: "Perkiraan Total Tanjakan (meter)",
    maxAltitudeLabel: "Ketinggian Maksimum rute (meter dpl, opsional)",
    distanceTitle: "Jarak target",
    presets: [
      { id: "5k", label: "5K", hint: "Cepat & seru", km: 5 },
      { id: "10k", label: "10K", hint: "Fondasi solid", km: 10 },
      { id: "21k", label: "21K", hint: "Half Marathon", km: 21.1 },
      { id: "42k", label: "42K", hint: "Full Marathon", km: 42.2 },
      { id: "custom", label: "Custom", hint: "Hingga 170K Ultra", km: 50 },
    ] as const,
    customKmLabel: "Jarak pilihan kamu (km)",
    dateSectionTitle: "Punya tanggal lomba?",
    dateModes: {
      dated: "Ada tanggal lomba",
      block: "Latihan tanpa lomba",
    },
    raceDateLabel: "Tanggal lomba",
    raceDateHint: "Minimal 2 minggu dari hari ini agar ada progres yang aman.",
    blockWeeksLabel: "Durasi blok latihan",
    secondaryRacesTitle: "Punya lomba uji coba sebelum lomba utama? (opsional)",
    secondaryRacesHint:
      "Cadenza otomatis mengatur penurunan beban (mini-taper) dan pemulihan sebelum dan sesudah lomba uji coba.",
    targetTimeToggle: "Punya target waktu finis?",
    targetTimeHint:
      "Opsional. Membantu estimasi pace lomba — tidak memaksa latihan terlalu keras sejak hari pertama.",
    hoursLabel: "Jam",
    minutesLabel: "Menit",
    secondsLabel: "Detik",
  },
  fitness: {
    presetTitle: "Gambaran paling cocok buatmu",
    presets: [
      {
        id: "beginner",
        title: "Baru mulai",
        desc: "Baru rutin lari ringan atau kembali setelah jeda panjang.",
        weeklyKm: 10,
        longestKm: 4,
      },
      {
        id: "intermediate",
        title: "Udah rutin",
        desc: "Sudah nyaman lari 3–4 kali seminggu dan ingin naik level.",
        weeklyKm: 25,
        longestKm: 10,
      },
      {
        id: "advanced",
        title: "Kejar PB",
        desc: "Sudah terbiasa volume tinggi dan siap memoles kecepatan.",
        weeklyKm: 48,
        longestKm: 16,
      },
    ] as const,
    weeklyKmLabel: "Rata-rata jarak 4 minggu terakhir",
    longestRunLabel: "Lari terpanjang 30 hari terakhir",
    benchmarkTitle: "Data pace atau hasil tes terakhir",
    hasBenchmark: "Ada hasil lomba / time trial",
    noBenchmark: "Saya belum punya data",
    noBenchmarkNote:
      "Tenang — rencana minggu awal akan memakai panduan Detak Jantung Zona 2 dan skala usaha 1–10 yang nyaman di suhu tropis.",
    benchmarkDistanceLabel: "Jarak lomba / tes",
    benchmarkTimeLabel: "Waktu tempuh",
    benchmarkDistances: [
      { id: "3k", label: "3K", meters: 3_000 },
      { id: "5k", label: "5K", meters: 5_000 },
      { id: "10k", label: "10K", meters: 10_000 },
      { id: "21k", label: "21K", meters: 21_097 },
    ] as const,
  },
  schedule: {
    daysTitle: "Hari tersedia untuk lari",
    daysHint:
      "Pilih minimal 2 hari. Hari yang tidak dipilih otomatis menjadi hari istirahat / non-lari.",
    daysOrder: [
      { dow: 1, short: "Sen", full: "Senin" },
      { dow: 2, short: "Sel", full: "Selasa" },
      { dow: 3, short: "Rab", full: "Rabu" },
      { dow: 4, short: "Kam", full: "Kamis" },
      { dow: 5, short: "Jum", full: "Jumat" },
      { dow: 6, short: "Sab", full: "Sabtu" },
      { dow: 0, short: "Min", full: "Minggu" },
    ] as const,
    longRunTitle: "Hari favorit untuk Long Run",
    longRunHint: "Biasanya akhir pekan saat waktu luang lebih panjang.",
    maxDurationTitle: "Batas waktu lari di hari sibuk",
    maxDurationLabel: "Maksimum durasi per sesi (Senin–Jumat)",
    longRunDurationNote:
      "Untuk hari Long Run, sistem otomatis memberi ruang ekstra saat jarak menanjak.",
  },
  prefs: {
    runsPerWeekLabel: "Frekuensi lari per minggu",
    runsPerWeekPreview: (runs: number) => `Kamu akan lari ${runs}× seminggu`,
    supportTitle: "Sesi pendukung performa",
    strengthTitle: "Sertakan Strength pelari",
    strengthDesc:
      "1–2×/minggu fokus pinggul, betis, dan core. Dijadwalkan jauh dari hari keras.",
    mobilityTitle: "Sertakan Mobility & Pemulihan",
    mobilityDesc: "Sesi singkat 15 menit menjaga kelenturan sendi.",
    riskTitle: "Gaya kenaikan volume",
    riskOptions: [
      {
        id: "conservative",
        label: "Konservatif",
        desc: "Naik pelan ~5,5%/minggu. Cocok untuk jaga sendi.",
      },
      {
        id: "normal",
        label: "Normal",
        desc: "Seimbang ~8%/minggu dengan Minggu Pemulihan rutin.",
      },
      {
        id: "aggressive",
        label: "Agresif",
        desc: "Maksimal ~10%/minggu. Tetap dijaga aturan keselamatan.",
      },
    ] as const,
    parqTitle: "Cek kesiapan fisik singkat (PAR-Q)",
    parqSubtitle:
      "Bukan diagnosis medis — hanya memastikan rencana awal aman untuk tubuhmu.",
    parqQuestions: [
      {
        key: "chestPain",
        label:
          "Pernah merasa nyeri dada atau sesak tidak wajar saat berolahraga?",
      },
      {
        key: "dizziness",
        label:
          "Sering merasa pusing berat hingga hampir pingsan saat beraktivitas?",
      },
      {
        key: "jointPain",
        label:
          "Sedang mengalami nyeri sendi/tulang aktif yang memburuk saat berlari?",
      },
      {
        key: "medicalCondition",
        label:
          "Ada anjuran dokter untuk membatasi aktivitas fisik intensitas sedang-tinggi?",
      },
    ] as const,
    parqFlaggedTitle: "Saran konsultasi tenaga kesehatan",
    parqFlaggedBody:
      "Karena ada kondisi yang perlu diperhatikan, sebaiknya konsultasikan dulu dengan dokter atau fisioterapis sebelum memulai sesi intensitas tinggi. Kamu tetap bisa menyusun rencana dengan mode Konservatif.",
    disclaimerLabel:
      "Saya paham bahwa Cadenza adalah pelatih latihan lari, bukan layanan medis atau diagnosis kesehatan.",
  },
  summary: {
    badge: "Tervalidasi 12 Aturan Aman",
    weeksUnit: "Durasi",
    runsPerWeekUnit: "Per Minggu",
    peakVolumeUnit: "Puncak Jarak",
    phaseBreakdownTitle: "Tahapan Program Latihan",
    phaseLabels: {
      base: "Adaptasi Dasar",
      build: "Peningkatan",
      peak: "Puncak Latihan",
      taper: "Pemulihan Lomba",
    } as const,
    zonesTitle: "Zona Latihan Kamu",
    zoneSourceLabels: {
      vdot: "Dikalibrasi dari catatan lomba dan zona detak jantungmu",
      target_estimate:
        "Estimasi aman dari target waktu dan zona detak jantungmu",
      rpe_fallback:
        "Memakai panduan Detak Jantung dan tes bicara (otomatis disesuaikan dalam 2–3 minggu)",
    } as const,
    warningsTitle: "Catatan penting untuk rencana ini",
    parqReminder:
      "Catatan PAR-Q: rencana ini memakai start yang hati-hati. Segera kurangi intensitas atau konsultasi tenaga kesehatan jika muncul keluhan.",
    submitCta: "Mulai rencana",
    submittingCta: "Menyimpan rencana...",
    regenerateError:
      "Gagal membuat pratinjau rencana. Periksa kembali isianmu.",
  },
  actions: {
    back: "Kembali",
    next: "Lanjut",
  },
} as const;

export function formatPaceSecPerKm(secPerKm: number): string {
  const safe = Math.max(120, Math.round(secPerKm));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}/km`;
}

export function formatMinutesAsClock(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} menit`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} menit`;
}
