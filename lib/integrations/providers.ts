export type WatchEcosystemProviderKey =
  | "file_import"
  | "intervals_icu"
  | "apple_health"
  | "fitbit"
  | "strava"
  | "garmin_official"
  | "coros_official";

export type WatchProviderAvailability =
  "available" | "gated" | "pending_partner_approval";

export interface WatchProviderCapability {
  key: WatchEcosystemProviderKey;
  name: string;
  pathwayLabel: string;
  availability: WatchProviderAvailability;
  connected: boolean;
  requestedScopeLabel: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  notes: string;
}

export interface WatchEcosystemFlags {
  stravaConfigured: boolean;
  fitbitConfigured: boolean;
  garminOfficialApproved?: boolean;
  corosOfficialApproved?: boolean;
}

export interface WatchConnectionOverviewInput {
  intervalsConnected: boolean;
  intervalsUpdatedAt: string | null;
  intervalsLastError?: string | null;
  stravaConnected: boolean;
  stravaUpdatedAt: string | null;
  stravaLastError?: string | null;
  watchTokenConfigured: boolean;
  watchTokenUpdatedAt: string | null;
  fitbitConnected: boolean;
  fitbitUpdatedAt: string | null;
  fitbitLastError?: string | null;
}

/**
 * Pure smartwatch ecosystem capability catalog (FR-66 / FR-23):
 * Honestly separates active pathways, feature-flagged official adapters,
 * and partner programs pending official API approval.
 */
export function buildWatchEcosystemStatuses(
  overview: WatchConnectionOverviewInput,
  flags: WatchEcosystemFlags,
): WatchProviderCapability[] {
  return [
    {
      key: "file_import",
      name: "Impor File .FIT / .GPX / .TCX",
      pathwayLabel: "Universal semua jam tangan",
      availability: "available",
      connected: true,
      requestedScopeLabel:
        "Berkas latihan lokal saja (koordinat GPS dibuang setelah jarak dihitung)",
      lastSyncedAt: null,
      lastSyncError: null,
      notes:
        "Selalu aktif sebagai jalur utama & cadangan bebas vendor dan bebas batas API eksternal.",
    },
    {
      key: "intervals_icu",
      name: "Intervals.icu",
      pathwayLabel: "Garmin Connect, COROS, Polar & Suunto",
      availability: "available",
      connected: overview.intervalsConnected,
      requestedScopeLabel:
        "Riwayat lari, Average Heart Rate, tidur, detak jantung istirahat, serta kirim workout terstruktur",
      lastSyncedAt: overview.intervalsUpdatedAt,
      lastSyncError: overview.intervalsLastError ?? null,
      notes:
        "Sinkronisasi otomatis gratis ke Garmin Connect/COROS tanpa langganan pihak ketiga.",
    },
    {
      key: "apple_health",
      name: "Apple Watch & Apple Health",
      pathwayLabel: "Jembatan HealthFit / iOS Shortcuts (Token + Anti-Replay)",
      availability: "available",
      connected: overview.watchTokenConfigured,
      requestedScopeLabel:
        "Unggah file/metrik lari via token terautentikasi dan header nonce anti-replay",
      lastSyncedAt: overview.watchTokenUpdatedAt,
      lastSyncError: null,
      notes:
        "Browser PWA tidak memiliki akses HealthKit langsung; gunakan HealthFit atau iOS Shortcuts sebagai jembatan resmi.",
    },
    {
      key: "fitbit",
      name: "Fitbit Web API",
      pathwayLabel: "OAuth 2.0 PKCE Resmi",
      availability: flags.fitbitConfigured ? "available" : "gated",
      connected: overview.fitbitConnected,
      requestedScopeLabel: "activity & heartrate (baca aktivitas lari saja)",
      lastSyncedAt: overview.fitbitUpdatedAt,
      lastSyncError: overview.fitbitLastError ?? null,
      notes: flags.fitbitConfigured
        ? "Koneksi resmi Fitbit aktif di server. Memutus koneksi tetap menyimpan riwayat lari terdahulu."
        : "Adapter OAuth 2.0 PKCE Fitbit siap dan terkunci oleh feature flag hingga kredensial developer Fitbit diaktifkan.",
    },
    {
      key: "strava",
      name: "Strava",
      pathwayLabel: "OAuth 2.0 + Webhook (Compliance Firewall)",
      availability: flags.stravaConfigured ? "available" : "gated",
      connected: overview.stravaConnected,
      requestedScopeLabel: "read & activity:read_all",
      lastSyncedAt: overview.stravaUpdatedAt,
      lastSyncError: overview.stravaLastError ?? null,
      notes:
        "Aktivitas asal Strava dikelola mesin deterministik dan selalu diblokir dari semua prompt AI Coach.",
    },
    {
      key: "garmin_official",
      name: "Garmin Health Partner API",
      pathwayLabel: "Kemitraan Developer Resmi Garmin",
      availability: flags.garminOfficialApproved
        ? "available"
        : "pending_partner_approval",
      connected: false,
      requestedScopeLabel:
        "Activity API (menunggu persetujuan program partner)",
      lastSyncedAt: null,
      lastSyncError: null,
      notes:
        "Menunggu persetujuan program developer resmi Garmin Health. Saat ini gunakan Intervals.icu untuk sinkronisasi otomatis Garmin Connect.",
    },
    {
      key: "coros_official",
      name: "COROS Official API",
      pathwayLabel: "Kemitraan API Resmi COROS",
      availability: flags.corosOfficialApproved
        ? "available"
        : "pending_partner_approval",
      connected: false,
      requestedScopeLabel:
        "Workout & Activity API (menunggu akses resmi COROS)",
      lastSyncedAt: null,
      lastSyncError: null,
      notes:
        "Menunggu persetujuan akses API resmi COROS. Saat ini gunakan Intervals.icu atau impor file .FIT.",
    },
  ];
}
