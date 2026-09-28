# BUILD_PROMPTS.md — Urutan Prompt Vibe Coding

Cara pakai: kirim satu prompt per sesi/tugas ke Antigravity, tinjau hasilnya, jalankan, commit, baru lanjut. Setiap prompt diawali dengan kalimat konteks yang sama.

**Kalimat pembuka (tempel di awal tiap tugas):**

> Baca `AGENTS.md`, `DESIGN.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, dan `docs/TRAINING_LOGIC.md`. Untuk tugas yang menyangkut tampilan, lihat juga layar terkait di proyek Cadenza lewat Stitch MCP sebagai referensi visual. Buat rencana singkat dulu (file yang akan disentuh, langkah, cara uji), tunggu persetujuan saya, lalu kerjakan hanya tugas di bawah.
>
> **Tugas:** [tempel prompt di bawah]

Untuk tugas non-tampilan (mesin latihan, database, Strava), baris Stitch MCP boleh dihapus.

---

## Fase 0 — Fondasi

**Prompt 0.1 — Scaffold**

> Inisialisasi proyek Next.js (App Router, TypeScript strict, Tailwind) sesuai `ARCHITECTURE.md`. Siapkan ESLint, Prettier, Vitest, struktur folder, `.env.example`, dan halaman placeholder untuk `/today`, `/plan`, `/progress`, `/profile`. Tanpa fitur lain.

**Prompt 0.2 — Design tokens & shell**

> Gunakan Stitch MCP untuk mengambil proyek Cadenza. Ekstrak token desain (warna, tipografi, spasi, radius, bayangan) dan reconcile dengan `DESIGN.md` di repo; bila ada konflik, `DESIGN.md` repo yang menang dan laporkan perbedaannya kepada saya. Terapkan sebagai CSS variables + Tailwind theme, termasuk mode gelap (`data-theme`), dengan font Unbounded, Plus Jakarta Sans, dan JetBrains Mono lewat next/font. Bangun komponen dasar: Button, BentoCard, StickerChip, StatBlock, BottomNav, Sheet, Toast, Skeleton. Buat halaman `/styleguide` yang menampilkan palet, tipografi, dan semua komponen di mode terang dan gelap. Jangan mengimplementasikan layar penuh dulu. Catat hasil uji kontras di `docs/design-notes.md`.

**Prompt 0.3 — Database & auth**

> Siapkan Supabase: migrasi untuk tabel di `ARCHITECTURE.md` bagian 4 lengkap dengan kebijakan RLS, login magic link/Google, middleware proteksi route, dan seed data contoh. Sertakan tes yang membuktikan pengguna A tidak bisa membaca data pengguna B.

## Fase 1 — Mesin latihan (inti produk)

**Prompt 1.1 — Zona pace**

> Implementasikan di `/lib/training/zones.ts`: hitung VDOT dari hasil lomba, turunkan pace Easy/Marathon/Threshold/Interval/Repetition, prediksi waktu lomba (Riegel, dalam rentang), dan fallback berbasis RPE. Fungsi murni dengan unit test.

**Prompt 1.2 — Validator**

> Implementasikan `validatePlan()` di `/lib/training/validate.ts` yang menegakkan 11 aturan di `TRAINING_LOGIC.md` bagian 8, mengembalikan daftar pelanggaran terstruktur. Tulis unit test lolos dan gagal untuk setiap aturan sebelum membuat generator.

**Prompt 1.3 — Generator**

> Implementasikan `generatePlan(input)` di `/lib/training/generate.ts`: klasifikasi level, periodisasi mundur dari tanggal lomba, progres volume, minggu cutback, distribusi sesi mingguan, template sesi, dan penempatan strength/mobility. Hasil harus selalu lolos `validatePlan()`; bila tidak, perbaiki otomatis. Uji untuk 5K/10K/HM/Marathon pada level pemula, menengah, dan lanjut.

**Prompt 1.4 — Adaptasi**

> Implementasikan `adaptPlan()` berdasarkan tabel di `TRAINING_LOGIC.md` bagian 9, dengan keluaran `before/after/reason`, dan wajib melewati validator. Sertakan skenario uji: sesi terlewat, RPE tinggi berturut-turut, absen dua minggu.

> **Titik henti:** minta pelari berpengalaman/pelatih meninjau output rencana sebelum lanjut ke UI.

## Fase 2 — Onboarding & tampilan rencana

**Prompt 2.1 — Onboarding**

> Bangun wizard onboarding 5 langkah sesuai PRD FR-3 s.d. FR-8 dan `DESIGN.md` 4.1 (ambil layar onboarding dari Stitch MCP sebagai referensi visual, lalu implementasikan dengan komponen dan token yang sudah ada), validasi Zod, simpan ke DB, panggil generator, dan tampilkan ringkasan rencana sebelum konfirmasi. Sertakan screening PAR-Q ringkas dan disclaimer.

**Prompt 2.2 — Hari Ini & Rencana**

> Bangun halaman Hari Ini dan Rencana (minggu/bulan) sesuai `DESIGN.md` 4.2–4.3 (ambil layar Hari Ini dan Rencana dari Stitch MCP sebagai referensi visual) dengan komponen SessionCard, WeekStrip, IntensityBar. Data dari DB.

**Prompt 2.3 — Detail sesi & log**

> Bangun halaman detail sesi (tujuan, StepList, target pace/RPE), aksi tandai selesai, log manual (jarak, durasi, RPE, feeling), serta pindah/lewati/tukar sesi dengan penghitungan ulang dan validasi.

## Fase 3 — PWA

**Prompt 3.1 — PWA dasar**

> Tambahkan Serwist, `manifest.webmanifest`, ikon (termasuk maskable), halaman `/offline`, precache app shell, dan cache rencana 14 hari. Sediakan tombol/instruksi instal (termasuk petunjuk iOS). Jalankan Lighthouse dan laporkan hasilnya.

**Prompt 3.2 — Offline write queue**

> Implementasikan antrean log offline (IndexedDB), sinkron saat online, banner status offline, dan penanganan konflik sederhana (last-write-wins dengan timestamp). Uji dengan mode pesawat.

## Fase 4 — Integrasi Strava

**Prompt 4.1 — OAuth & sync**

> Implementasikan Strava OAuth (server-side), penyimpanan token terenkripsi, webhook dengan verifikasi, backfill 8 minggu terakhir, tabel `activities` idempoten, dan `matchSession()`. Jelaskan lebih dulu batasan Strava API Agreement yang relevan dan data apa yang akan diproses.

**Prompt 4.2 — Impor file**

> Tambahkan unggah .fit/.gpx/.tcx, parser, dan pencocokan ke sesi terencana sebagai jalur cadangan.

## Fase 5 — Strength, mobility, coach

**Prompt 5.1 — Pustaka latihan**

> Buat tabel `exercises` + seed minimal 30 gerakan (strength untuk pelari, mobility, yoga, pilates) dengan instruksi, level, alat, dan catatan keselamatan. Tampilkan dalam detail sesi. Ilustrasi sebagai SVG garis sederhana atau placeholder yang jelas.

**Prompt 5.2 — Coach (LLM)**

> Tambahkan endpoint server `/api/coach/explain` yang memakai LLM untuk menulis `purpose`, `coach_note`, dan `tips` dalam JSON tervalidasi Zod. LLM dilarang mengubah angka. Sertakan cache per sesi, fallback templat, dan batasan data yang dikirim (tanpa identitas/GPS).

**Prompt 5.3 — Adaptasi otomatis & notifikasi**

> Tambahkan cron harian untuk `adaptPlan()`, banner adaptasi dengan opsi urungkan, dan Web Push pengingat sesi (izin diminta setelah nilai terlihat).

## Fase 6 — Progres & pemolesan

**Prompt 6.1 — Progres**

> Bangun halaman Progres (volume mingguan, tren pace easy, konsistensi 12 minggu, prediksi lomba) dengan kesimpulan satu kalimat per grafik dan alternatif tabel untuk aksesibilitas.

**Prompt 6.2 — Audit akhir**

> Audit aksesibilitas (WCAG 2.2 AA), performa (LCP, ukuran JS), keamanan (RLS, secret, webhook), dan kepatuhan `AGENTS.md`. Buat daftar temuan berprioritas dan perbaiki yang kritis.

---

## Tips vibe coding yang efektif

- Selalu minta **rencana dulu**, baru kode. Tolak rencana yang menyentuh terlalu banyak file.
- Commit setelah setiap prompt berhasil; kalau hasil berantakan, kembali ke commit terakhir daripada menumpuk perbaikan.
- Tempel pesan error lengkap + langkah reproduksi, bukan "tidak jalan".
- Minta agent menulis tes lebih dulu untuk logika latihan.
- Perbarui dokumen di `/docs` setiap kali ada keputusan baru supaya agent tidak "lupa".
- Jangan andalkan LLM untuk menetapkan aturan fisiologi; validasi dengan sumber tepercaya atau pelatih.

## Checklist siap-mulai

- [ ] Buat repo: `AGENTS.md` dan `DESIGN.md` di root, dokumen lain di `/docs`
- [ ] Gabungkan DESIGN.md dari Stitch dengan `DESIGN.md` Cadenza jadi satu file (hapus versi lama agar tidak ada dua sumber)
- [ ] Pastikan Stitch MCP terhubung di Antigravity ("List my Stitch projects") dan API key tidak masuk repo
- [ ] Buat proyek Supabase dan aplikasi Strava (developer) untuk kredensial
- [ ] Tentukan nama produk dan ikon
- [ ] Putuskan penyedia LLM dan batas biaya
- [ ] Siapkan 1–2 hasil lomba/tes terbaru Anda untuk menghitung zona pace
