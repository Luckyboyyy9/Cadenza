export const EXERCISE_CATEGORY_LABELS: Record<string, string> = {
  all: "Semua",
  strength: "Strength",
  mobility: "Mobilitas",
  yoga: "Yoga",
  pilates: "Pilates",
  plyometrics: "Pliometrik",
};

export const EXERCISE_LEVEL_LABELS: Record<string, string> = {
  beginner: "Pemula",
  intermediate: "Menengah",
  advanced: "Mahir",
};

export const EXERCISE_MUSCLE_LABELS: Record<string, string> = {
  quadriceps: "Paha Depan",
  hamstrings: "Hamstring",
  glutes: "Bokong (Glutes)",
  gluteus_medius: "Gluteus Medius",
  gluteus_maximus: "Gluteus Maximus",
  calves: "Betis",
  soleus: "Soleus",
  gastrocnemius: "Gastrocnemius",
  achilles: "Tendon Achilles",
  ankles: "Pergelangan Kaki",
  tibialis_anterior: "Tulang Kering",
  foot_arch: "Lengkung Kaki",
  hips: "Pinggul",
  hip_flexors: "Fleksor Pinggul",
  hip_rotators: "Rotator Pinggul",
  adductors: "Paha Dalam",
  piriformis: "Piriformis",
  psoas: "Psoas",
  core: "Core",
  transverse_abdominis: "Core Dalam",
  obliques: "Otot Samping",
  multifidus: "Stabilitas Tulang Belakang",
  upper_back: "Punggung Atas",
  thoracic_spine: "Tulang Toraks",
  lower_back: "Punggung Bawah",
  chest: "Dada",
  shoulders: "Bahu",
  sciatic_nerve: "Mobilitas Saraf Belakang",
  recovery: "Pemulihan Menyeluruh",
};

export const EXERCISE_EQUIPMENT_LABELS: Record<string, string> = {
  none: "Tanpa Alat",
  bodyweight: "Berat Badan",
  mat: "Matras",
  wall: "Dinding",
  step: "Anak Tangga",
  bench: "Bangku",
  chair: "Kursi",
  dumbbell: "Dumbbell",
  resistance_band: "Resistance Band",
};

export const COACH_UI_COPY = {
  exerciseSection: {
    mainTitle: "Pustaka Gerakan Sesi",
    warmupTitle: "Pemanasan & Aktivasi Pelari",
    mainSubtitle:
      "Lakukan gerakan terkontrol berikut dengan memperhatikan catatan keselamatan.",
    warmupSubtitle:
      "Siapkan sendi pergelangan kaki, pinggul, dan irama langkah sebelum lari.",
    browseAllBtn: (count: number) => `Semua (${count})`,
    sheetTitle: "Pustaka Gerakan Cadenza",
    sheetSubtitle:
      "Kurasi latihan strength, mobilitas, yoga, pilates, dan pliometrik khusus pelari.",
    safetyPrefix: "Keselamatan:",
    equipmentPrefix: "Alat:",
  },
  coachCard: {
    title: "Penjelasan Coach",
    explainBtn: "Minta Penjelasan Coach",
    refreshBtn: "Perbarui Penjelasan",
    loadingBtn: "Menyusun penjelasan...",
    whyLabel: "Tujuan Fisiologis",
    noteLabel: "Catatan Strategi",
    tipsLabel: "Tips Praktis",
    sourceLlmBadge: "Ringkasan AI · Angka Terkunci",
    sourceTemplateBadge: "Panduan Deterministik",
    firewallNote:
      "Angka jarak, durasi, dan pace berasal dari mesin rencana tervalidasi. Data Strava tidak pernah dikirim ke model AI.",
  },
  adaptationBanner: {
    title: "Rencana Diadaptasi Otomatis",
    undoBtn: "Urungkan Perubahan",
    acceptBtn: "Mengerti & Pertahankan",
    undoneToast: "Adaptasi diurungkan. Rencana dikembalikan seperti semula.",
    acceptedToast: "Adaptasi dikonfirmasi.",
    evaluateBtn: "Evaluasi Adaptasi Minggu Ini",
  },
  pushCard: {
    title: "Pengingat Sesi Harian",
    subtitle:
      "Aktifkan notifikasi Web Push agar Anda diingatkan 1 hari atau pagi hari sebelum sesi terjadwal.",
    valueHint:
      "Anda sudah memiliki rencana aktif—pengingat membantu menjaga konsistensi mingguan ≥ 70%.",
    enableBtn: "Aktifkan Notifikasi",
    disableBtn: "Nonaktifkan Notifikasi",
    testBtn: "Kirim Pengingat Uji",
    unsupported: "Browser atau perangkat ini belum mendukung Web Push.",
    permissionDenied:
      "Izin notifikasi diblokir browser. Ubah lewat ikon gembok di bilah alamat untuk mengaktifkan.",
    pushServiceUnavailable:
      "Layanan Web Push browser saat ini tidak tersedia atau diblokir (sering terjadi di browser Brave tanpa Google Push Services, mode Privat/Incognito, atau webview).",
    pushServiceHint:
      "Jika memakai Brave: buka Settings > Privacy and security > aktifkan Use Google services for push messaging. Jika memakai Chrome/Safari: pastikan bukan mode Privat dan untuk iPhone pasang Cadenza ke Layar Utama terlebih dahulu.",
    notConfigured:
      "Kunci VAPID Web Push belum tersedia di server. Hubungi administrator.",
    enabledBadge: "Aktif",
    hourLabel: "Jam pengingat (WIB/lokal):",
    hourSavedToast: "Preferensi pengingat disimpan.",
  },
} as const;
