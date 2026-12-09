# ARCHITECTURE.md — Arsitektur Teknis

## 1. Stack yang direkomendasikan

| Lapisan          | Pilihan                                                         | Alasan                                                                       |
| ---------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Framework        | **Next.js (App Router) + TypeScript**                           | Satu basis kode untuk web + PWA, server actions/route handlers untuk webhook |
| UI               | Tailwind CSS + shadcn/ui (dikustom sesuai `design.md`) + Lucide | Cepat, konsisten dengan token                                                |
| State/data klien | TanStack Query + Zustand (seperlunya)                           | Cache, sinkron, offline-friendly                                             |
| Database & Auth  | **Supabase** (Postgres + Auth + RLS)                            | Cepat untuk MVP, RLS untuk isolasi data                                      |
| PWA              | **Serwist** (service worker untuk Next.js) + Web App Manifest   | Precache, runtime cache, background sync                                     |
| Validasi         | Zod                                                             | Skema tunggal untuk form, API, dan output LLM                                |
| Tanggal          | date-fns + date-fns-tz                                          | Zona waktu pengguna                                                          |
| Grafik           | Recharts atau visx                                              | Ringan, dapat diaksesibilitaskan                                             |
| LLM              | Gemini atau Claude via API (server-side saja)                   | Penjelasan coach, ringkasan; bukan sumber angka beban                        |
| Deploy           | Vercel (web) + Supabase (DB)                                    | Cepat; cron lewat Vercel Cron / Supabase pg_cron                             |
| Test             | Vitest (unit, terutama mesin latihan), Playwright (e2e)         | Mesin latihan harus teruji ketat                                             |

Catatan: ini rekomendasi. Jika ingin alternatif (mis. SvelteKit, Firebase), perbarui file ini dulu.

## 2. Prinsip arsitektur

1. **Mesin latihan deterministik, LLM sebagai penjelas.** Struktur rencana, volume, dan pace dihitung kode (`/lib/training`). LLM hanya menulis penjelasan/saran dari data terstruktur dan tidak boleh mengubah angka tanpa lewat validator.
2. **Validator wajib (12 aturan keselamatan).** Setiap rencana (dibuat atau diadaptasi) melewati `validatePlan()` yang menegakkan 12 aturan keselamatan di `TRAINING_LOGIC.md` (termasuk _Single-Session Distance Spike ≤ 10%_).
3. **Compliance Firewall Strava API.** Sesuai kebijakan Strava API Agreement (Nov 2024–2026), data aktivitas dari `provider = 'strava'` **dilarang** dikirim ke model AI/LLM (termasuk _inference-only prompt_ atau RAG) dan hanya boleh ditampilkan kepada pengguna pemiliknya. Data Strava hanya diolah oleh mesin deterministik (`/lib/training`). Jalur impor file `.fit/.gpx/.tcx` (Garmin, COROS, Polar, Suunto, Apple Watch) diposisikan sebagai jalur kelas satu sejajar Strava.
4. **Offline-first untuk membaca.** Rencana 14 hari ke depan di-cache; penulisan offline masuk antrean dan disinkronkan.
5. **Integrasi idempoten.** Sync Strava & impor file aman diulang; identitas aktivitas memakai `(provider, external_id)` unik.
6. **Rahasia hanya di server.** Token OAuth, kunci LLM, dan service role tidak pernah sampai ke klien.

## 3. Struktur folder

```
/app
  (auth)/login
  (app)/today
  (app)/plan
  (app)/plan/[sessionId]
  (app)/progress
  (app)/profile
  auth/callback
  auth/signout
  onboarding/
  api/
    strava/callback
    strava/webhook
    cron/daily-adapt
    coach/explain
/components        # ui/, auth/, training/, layout/ (mengikuti DESIGN.md)
/hooks             # React Query & custom hooks (pola modular KORA)
/stores            # Zustand stores: tema, preferensi, offline (pola KORA)
/services          # Klien API & query terstruktur (pola KORA)
/types             # Kontrak tipe domain (pola KORA)
/utils             # Format pace/jarak, tanggal WIB, error handler (pola KORA)
/lib
  training/        # generator, zones, adapt, validate (murni, tanpa I/O)
  auth/            # sanitasi redirect, masking email, skema auth
  integrations/    # strava, fit-parser
  llm/             # prompt + skema output
  db/              # klien Supabase browser/server/proxy + database.types.ts
  pwa/             # helper cache/sync
/scripts           # verify_all.sh (gerbang otomatis ala KORA), verify_rls.sql
/supabase/migrations
/tests
/.agents/skills
```

## 4. Model data (ringkas)

```sql
profiles(id, user_id, display_name, birth_year, units, timezone, locale, min_run_distance_m, min_long_run_distance_m, created_at)

goals(id, user_id, distance_m, race_date, target_time_s, status, created_at)

fitness_snapshots(id, user_id, weekly_km_4w, longest_run_m, recent_race_distance_m,
                  recent_race_time_s, vdot, hr_max, hr_rest, captured_at)

availability(id, user_id, days_available int[], long_run_day int,
             max_minutes_by_day jsonb, risk_tolerance, include_strength bool, include_mobility bool)

plans(id, user_id, goal_id, start_date, end_date, version, status, generator_version)

plan_weeks(id, plan_id, week_index, phase, target_km, is_cutback bool)

sessions(id, plan_week_id, user_id, date, type, title, purpose,
         planned_distance_m, planned_duration_s, structure jsonb,
         target_pace_low_s, target_pace_high_s, target_rpe, status,
         moved_from date null)

activities(id, user_id, provider, external_id, started_at, distance_m, moving_time_s,
           avg_hr, elevation_m, raw jsonb, matched_session_id null,
           unique(provider, external_id))

session_logs(id, session_id, user_id, rpe, feeling, notes, source)

exercises(id, name, category, muscles text[], level, equipment text[], instructions, media_url)

integrations(id, user_id, provider, external_user_id, access_token_enc,
             refresh_token_enc, expires_at, scope, status)

adaptations(id, plan_id, created_at, reason, before jsonb, after jsonb, accepted bool null)
```

Semua tabel berisi data pengguna wajib memakai **RLS** dengan pola `TO authenticated` dan InitPlan `((SELECT auth.uid()) = user_id)` (baik `USING` maupun `WITH CHECK` untuk `UPDATE`), serta indeks berawalan `user_id`. Katalog bersama (`exercises`) mengizinkan `SELECT TO authenticated` tanpa akses tulis dari klien. Token disimpan terenkripsi (mis. pgsodium/vault atau enkripsi aplikasi). Pengembangan & audit RLS dijalankan pada proyek **Supabase Cloud (dev)** melalui Supabase MCP + file migrasi di `/supabase/migrations` (tanpa kewajiban Docker lokal).

## 5. Alur utama

**Pembuatan rencana:** onboarding → simpan `goal`, `fitness_snapshot`, `availability` → `generatePlan()` (murni) → `validatePlan()` → simpan `plan/plan_weeks/sessions` → LLM (opsional) menulis `purpose` dan ringkasan → tampilkan.

**Sinkron Strava:** OAuth → simpan token → webhook `activity create/update` → ambil detail → simpan `activities` → `matchSession()` (tanggal ±1 hari, tipe/jarak mendekati) → tandai selesai → jadwalkan evaluasi adaptasi.

**Adaptasi harian (cron):** untuk tiap pengguna aktif, hitung rencana vs aktual minggu berjalan → `adaptPlan()` → `validatePlan()` → simpan `adaptations` → tampilkan banner dengan opsi urungkan.

**Offline:** service worker meng-cache app shell + respons rencana; log tulis dimasukkan ke IndexedDB queue dan dikirim saat online (Background Sync bila tersedia, fallback saat aplikasi dibuka).

## 6. Integrasi jam tangan & platform

| Platform                 | Jalur realistis                       | Catatan                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Strava**               | OAuth + webhook (API publik)          | Jalur sinkron otomatis MVP. **Patuhi Strava API Agreement (2024–2026):** dilarang mengirim data Strava ke LLM/AI (termasuk _inference-only_), hanya tampilkan ke pemilik akun, dan gunakan hanya di mesin deterministik |
| **File .fit/.gpx/.tcx**  | Unggah langsung + parser (kelas satu) | Mendukung semua smartwatch (Garmin, COROS, Polar, Suunto, Apple Watch via HealthFit) dengan stream HR/cadence/elevasi lengkap; 100% milik pengguna dan bebas larangan AI Strava                                         |
| **Garmin**               | Garmin Connect Developer Program      | Perlu pendaftaran/persetujuan bisnis; tunda                                                                                                                                                                             |
| **Coros**                | Program partner API                   | Perlu persetujuan; tunda                                                                                                                                                                                                |
| **Fitbit**               | Fitbit Web API                        | Status API bertransisi; verifikasi dokumentasi terbaru sebelum membangun                                                                                                                                                |
| **Apple Watch / Health** | HealthKit hanya untuk app native      | Tidak bisa dari PWA; butuh app iOS pendamping (fase akhir)                                                                                                                                                              |

Semua status di atas harus diverifikasi ulang saat fase integrasi karena kebijakan API bisa berubah.

## 7. PWA teknis

- `manifest.webmanifest`: `name` ("Cadenza — AI Running Coach"), `short_name` ("Cadenza"), `display: standalone`, `start_url: /today`, ikon 192/512 + maskable, `theme_color`, `background_color`, `lang: id`.
- Strategi cache: app shell = precache; rencana = stale-while-revalidate; gambar latihan = cache-first; API tulis = network-only + antrean.
- Halaman `/offline` sebagai fallback navigasi.
- Update service worker: tampilkan toast "Versi baru tersedia — muat ulang".
- iOS: instal lewat "Tambahkan ke Layar Utama"; Web Push di iOS hanya bila terpasang di layar utama. Sediakan instruksi di UI.
- Uji dengan Lighthouse (PWA, performa, aksesibilitas) tiap rilis.

## 8. Integrasi LLM

- Panggilan hanya dari server; batasi data yang dikirim (tanpa nama, koordinat GPS, data identitas, dan **tanpa data aktivitas yang bersumber dari `provider = 'strava'`**).
- Payload `/api/coach/explain` hanya menggunakan struktur sesi rencana buatan Cadenza + input manual RPE/feeling pengguna (atau ringkasan agregat non-Strava).
- Output berbentuk JSON terstruktur (Zod) untuk `purpose`, `coach_note`, `tips`; tolak jika tidak lolos skema.
- Prompt menyertakan aturan: "Jangan mengubah angka jarak/pace/durasi. Jangan memberi diagnosis medis. Bahasa Indonesia, nada suportif."
- Cache hasil per sesi agar biaya rendah; fallback teks templat bila LLM gagal.

## 9. Keamanan & privasi

- RLS di semua tabel, service role hanya di server/cron.
- Verifikasi tanda tangan/verify token pada webhook.
- Rate limiting pada endpoint publik.
- Ekspor dan hapus akun menghapus token dan data terkait.
- Hormati UU PDP; sediakan kebijakan privasi sebelum dipublikasikan.
- Data kesehatan: kumpulkan seminimal mungkin dan jelaskan tujuannya.

## 10. Variabel lingkungan (contoh)

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server only
STRAVA_CLIENT_ID=
STRAVA_CLIENT_SECRET=             # server only
STRAVA_WEBHOOK_VERIFY_TOKEN=
LLM_API_KEY=                      # server only
CRON_SECRET=
VAPID_PUBLIC_KEY=                 # v0.2
VAPID_PRIVATE_KEY=                # v0.2, server only
```
