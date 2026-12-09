export const PWA_UI_COPY = {
  banner: {
    offlineTitle: "Kamu sedang offline",
    offlineBody:
      "Jadwal 14 hari tetap bisa dibuka. Catatan latihanmu akan disimpan di perangkat dan otomatis disinkronkan saat koneksi kembali.",
    pendingTitle: (count: number) => `${count} catatan menunggu sinkronisasi`,
    syncNowBtn: "Sinkronkan sekarang",
    syncingLabel: "Menyinkronkan...",
    syncDoneToast: (applied: number, skipped: number) =>
      skipped > 0
        ? `${applied} catatan tersinkron (${skipped} dilewati karena data server lebih baru).`
        : `${applied} catatan offline berhasil disinkronkan.`,
  },
  install: {
    badge: "WEB APP (PWA)",
    title: "Pasang Cadenza di Layar Utama",
    subtitle:
      "Buka lebih cepat layaknya aplikasi native, dengan akses offline jadwal 14 hari ke depan.",
    installBtn: "Pasang Web App",
    installedNote: "Aplikasi sudah terpasang di perangkat ini.",
    iosTitle: "Pengguna iPhone / iPad (Safari)",
    iosSteps: [
      "Ketuk ikon Bagikan (kotak dengan panah ke atas) di bilah Safari.",
      "Gulir ke bawah lalu pilih 'Tambah ke Layar Utama' (Add to Home Screen).",
      "Ketuk 'Tambah' — Cadenza akan berjalan penuh dalam mode Web App.",
    ],
    desktopFallbackNote:
      "Di browser Chrome/Edge, klik ikon instal di sebelah kanan kolom alamat atau menu browser -> Pasang Cadenza.",
  },
  shellSwitcher: {
    label: "Tampilan",
    web: "Web",
    webApp: "Web App",
    descriptionWeb:
      "Tata letak website responsif dengan navigasi atas di desktop & kartu instal PWA.",
    descriptionWebApp:
      "Shell aplikasi ringkas bergaya mobile app dengan bilah tab bawah tetap aktif.",
  },
  offlinePage: {
    badge: "MODE OFFLINE",
    title: "Koneksi internet sedang terputus",
    subtitle:
      "Tenang — rencana 14 hari terakhir yang sudah tersimpan di perangkat ini tetap bisa kamu lihat.",
    retryBtn: "Coba muat ulang",
    cachedPlanTitle: "Jadwal Tersimpan (14 Hari)",
    noCachedPlan:
      "Belum ada jadwal yang tersimpan di perangkat ini. Buka halaman Hari Ini atau Rencana saat online sekali agar tersimpan otomatis.",
    pendingCountNote: (count: number) =>
      `Ada ${count} log latihan offline yang siap disinkronkan begitu internet nyambung lagi.`,
    backTodayBtn: "Buka Hari Ini",
  },
  sessionOffline: {
    queuedComplete:
      "Tersimpan offline. Sesi ditandai selesai dan akan sinkron saat online.",
    queuedManualLog:
      "Catatan manual disimpan di perangkat dan akan sinkron saat online.",
    queuedSkip:
      "Status terlewat disimpan offline dan akan sinkron saat koneksi kembali.",
    moveRequiresOnline:
      "Pindah hari dan tukar sesi butuh koneksi internet untuk memvalidasi 12 aturan jadwal di server.",
  },
} as const;
