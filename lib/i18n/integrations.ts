export const INTEGRATIONS_UI_COPY = {
  sectionTitle: "Sinkronisasi Smartwatch & Strava",
  importCard: {
    badge: "SEMUA JAM TANGAN",
    title: "Impor File .FIT / .GPX / .TCX",
    subtitle:
      "Jalur utama bebas batas kecerdasan buatan (AI) untuk Garmin, COROS, Polar, Suunto, dan Apple Watch. Sistem otomatis mencocokkan ke sesi terdekat & menghitung beban latihan.",
    cta: "Pilih File Latihan",
    sheetTitle: "Unggah Aktivitas Jam Tangan",
    sheetHint:
      "Mendukung .fit, .gpx, dan .tcx (maksimal 10 MB per file, hingga 10 file sekaligus). Koordinat GPS hanya dipakai menghitung jarak dan tidak disimpan.",
    uploading: "Memproses file...",
    submitBtn: "Impor & Cocokkan Sesi",
    matchedLabel: (title: string) => `Cocok ke: ${title}`,
    unmatchedLabel: "Tersimpan di riwayat (belum terikat sesi khusus)",
  },
  watchAutoSync: {
    badge: "AUTO-SYNC PRIBADI",
    title: "Kirim Otomatis dari Jam / HP",
    subtitle:
      "Jalur cepat untuk iPhone / Apple Watch (lewat aplikasi HealthFit atau iOS Shortcuts) maupun skrip jam agar file .fit/.gpx/.tcx otomatis masuk ke Cadenza tiap selesai lari.",
    activeStatus: "Token sinkronisasi aktif",
    inactiveStatus: "Belum ada token sinkronisasi",
    generateBtn: "Buat Token Sync",
    rotateBtn: "Buat Ulang Token",
    revokeBtn: "Cabut Token",
    tokenNotice:
      "Salin token ini sekarang. Demi keamanan, token polos hanya ditampilkan sekali.",
    endpointLabel: "Alamat Tujuan Sinkron",
    iphoneGuideSummary: "Cara pasang di iPhone (HealthFit & Shortcuts)",
  },
  intervals: {
    badge: "GARMIN / COROS GRATIS",
    title: "Sambungkan Intervals.icu",
    subtitle:
      "Jalur otomatis 100% gratis tanpa langganan Strava: sinkronisasi lari dari Garmin Connect, COROS, Polar, & Suunto langsung masuk dan jadwal terstruktur bisa dikirim ke jam.",
    guideHint:
      "Cara hubungkan jam Garmin / COROS: (1) Buat akun gratis di intervals.icu/settings. (2) Hubungkan Garmin Connect / COROS di menu Connections. (3) Gulir ke bagian Developer Settings paling bawah, salin kode akses Anda lalu tempel di bawah ini (ID atlet boleh dikosongkan).",
    apiKeyLabel: "Kode Akses Intervals.icu",
    athleteIdLabel: "ID Atlet (opsional, boleh kosong)",
    connectBtn: "Hubungkan Intervals.icu",
    syncNowBtn: "Sinkronkan Sekarang",
    fullBackfillBtn: "Tarik Riwayat 3 Tahun",
    disconnectBtn: "Putuskan Intervals.icu",
    connectedStatus: () => "Terhubung",
  },
  strava: {
    badge: "STRAVA OTOMATIS",
    title: "Sambungkan Akun Strava",
    subtitle:
      "Setiap aktivitas dari Garmin/COROS yang masuk ke Strava otomatis tersinkron ke Cadenza hingga 8 minggu ke belakang.",
    complianceNote:
      "Patuh kebijakan Strava: aktivitas Strava hanya diolah mesin latihan (beban latihan, pencocokan sesi, progres) dan tidak pernah dikirim ke kecerdasan buatan (AI).",
    connectBtn: "Hubungkan Strava",
    syncNowBtn: "Sinkronkan 8 Minggu",
    disconnectBtn: "Putuskan Strava",
    connectedStatus: () => "Terhubung",
    notConfiguredNotice:
      "Integrasi Strava belum diaktifkan di server ini. Gunakan fitur Impor .FIT/.GPX/.TCX atau Sinkronisasi Otomatis Jam yang sudah langsung siap pakai.",
    connectedToast: (imported: number, matched: number) =>
      `Strava terhubung! ${imported} lari disinkronkan (${matched} cocok ke jadwal).`,
    errorMessages: {
      access_denied: "Otorisasi Strava dibatalkan.",
      invalid_state:
        "Sesi verifikasi Strava tidak valid. Coba hubungkan ulang.",
      exchange_failed: "Gagal menukar token Strava. Periksa kredensial server.",
    } as Record<string, string>,
  },
  recentActivities: {
    title: "Aktivitas Jam Tangan Terakhir",
    empty:
      "Belum ada aktivitas smartwatch yang masuk. Unggah file .fit/.gpx/.tcx pertamamu atau hubungkan Strava.",
  },
  providerLabels: {
    strava: "Strava",
    fit_file: "File .FIT",
    gpx_file: "File .GPX",
    tcx_file: "File .TCX",
    garmin: "Garmin Bridge",
    coros: "COROS Bridge",
    intervals_icu: "Intervals.icu",
    fitbit: "Fitbit",
    apple_health: "Apple Watch",
  } as Record<string, string>,
  fitbit: {
    badge: "FITBIT RESMI",
    title: "Sambungkan Akun Fitbit",
    subtitle:
      "Sinkronkan aktivitas lari dari Fitbit Web API lewat OAuth 2.0 PKCE terenkripsi. Memutus koneksi tetap menyimpan riwayat lari terdahulu.",
    connectBtn: "Hubungkan Fitbit",
    syncNowBtn: "Sinkronkan Fitbit",
    disconnectBtn: "Putuskan Fitbit",
    connectedStatus: () => "Terhubung",
    notConfiguredNotice:
      "Adapter resmi Fitbit siap dipakai, namun saat ini belum diaktifkan di server ini. Gunakan impor file .FIT/.GPX/.TCX atau Intervals.icu yang sudah aktif.",
    connectedToast: (imported: number, matched: number) =>
      `Fitbit terhubung! ${imported} lari disinkronkan (${matched} cocok jadwal).`,
    errorMessages: {
      access_denied: "Otorisasi Fitbit dibatalkan.",
      invalid_state: "Sesi verifikasi Fitbit tidak valid. Coba ulang.",
      exchange_failed: "Gagal menukar token otorisasi Fitbit.",
    } as Record<string, string>,
  },
} as const;
