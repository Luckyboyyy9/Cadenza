# DESIGN.md — Design System Cadenza (v0.6 · Fajar Telemetri Editorial)

> Versi 0.6 (Sumber kebenaran tunggal UI & token desain). Selaras dengan [app/globals.css](./app/globals.css), [app/layout.tsx](./app/layout.tsx), dan [docs/design-notes.md](./docs/design-notes.md).
>
> Agent: token CSS di bawah adalah satu-satunya sumber gaya. Dilarang menulis hex langsung di komponen TSX, menambah keluarga font baru, atau memakai judul huruf kapital ber-spasi (`tracking-wider uppercase`) ala template generik. Gunakan komponen reusable (`StickerChip`, `ToolbarButton`, `SegmentedTabs`, `Button`, `CustomDropdown`, `DatePicker`, `ProgressRing`) agar konsistensi terjaga di seluruh layar.

---

## 1. Arah Visual

**Nama konsep:** _Fajar Telemetri Editorial_ (Cool Ice-Slate × Deep Ocean pada mode terang; OLED Pitch-Black `#000000` × Electric Cyan `#38c6f4` × Royal Violet `#9b8cff` pada mode gelap).  
**Kata kunci:** satu kartu focal per layar, tanpa kotak-di-dalam-kotak, hirarki angka presisi, kalimat _sentence case_, bebas emoticon/emoji (hanya ikon Lucide), dan bukan tampilan template generik.

Prinsip utama:

1. **Permukaan bertingkat (L0–L3) & Aturan Satu Hero:** Kanvas (`--background`) → Permukaan Hero/Sheet (`--surface`) → Sub-permukaan/Input (`--surface-2`) → Elemen aktif (`--surface-3`). Setiap halaman utama cukup memiliki **satu kartu Hero utama** (`rounded-3xl border border-border bg-surface` dengan _radial accent wash_ halus 9%), sementara blok pendukung disusun sebagai `<section>` terbuka berpemisah garis tipis (`border-t border-border` / `divide-y divide-border`).
2. **Pemisahan peran `--primary`, `--accent`, dan warna zona:** `--primary` dibuat netral tinta tinggi untuk tombol aksi utama agar tidak bentrok dengan data; `--accent` dicadangkan hemat untuk elemen interaktif aktif (tab navigasi, _focus ring_, cincin/bar progres, batas hari ini, indikator seleksi); `--secondary` dan `--zone-*` khusus untuk Prediksi Lomba dan zona intensitas latihan.
3. **Angka presisi sebagai bintang:** Jarak hero, pace, detak jantung, rekor waktu, dan metrik beban memakai `tabular-nums` sejajar dan mudah dipindai dalam 3 detik.
4. **Tanpa tekanan berlebih:** Fokus pada _Konsistensi Mingguan_, kesiapan pemulihan, dan target sesi harian; tanpa XP/Level, confetti paksa, atau streak harian yang memicu kelelahan.
5. **Satu aturan responsif:** Mobile-first (`360 px` dan `430 px`) dengan `BottomNav` aman dari _notch/home indicator_, serta header/grid 2-kolom rapi di desktop (`≥ 1024 px`).

---

## 2. Design Tokens (Sinkron 100% dengan `app/globals.css`)

### 2.1 Mode Terang (`:root` — Cool Ice-Slate × Deep Ocean × Royal Violet)

| Token CSS                            | Hex                               | Peran                                                                                |
| :----------------------------------- | :-------------------------------- | :----------------------------------------------------------------------------------- |
| `--background`                       | `#f4f6f9`                         | L0 · Kanvas utama Fajar Telemetri                                                    |
| `--surface`                          | `#ffffff`                         | L1 · Kartu hero & sheet                                                              |
| `--surface-2`                        | `#ebeef3`                         | L2 · Input & kontainer netral                                                        |
| `--surface-3`                        | `#dde2ea`                         | L3 · Latar hover / placeholder media                                                 |
| `--border` / `--border-strong`       | `#d9dfe7` / `#7b879a`             | Garis tepi bertingkat (`--border-strong` >= 3:1 untuk komponen non-teks)             |
| `--foreground` / `--muted` / `--ink` | `#0e1726` / `#4b586a` / `#0e1726` | Teks utama, sekunder, dan teks di atas badge terang                                  |
| `--primary` / `--on-primary`         | `#0e1726` / `#ffffff`             | CTA utama netral tinta (tidak bentrok dengan warna zona/telemetri)                   |
| `--accent` / `--on-accent`           | `#0b63a8` / `#ffffff`             | Aksen aktif terarah (tab nav aktif, cincin progres, fokus, garis utama telemetri)    |
| `--secondary` / `--on-secondary`     | `#6d4fd8` / `#ffffff`             | Aksen sekunder violet (Prediksi Lomba, garis detak jantung / daya tahan)             |
| `--volt`                             | `#38bdf8`                         | Aksen Sky Azure (hanya isi badge/chip dengan teks `--ink`)                           |
| `--aqua` / `--aqua-strong`           | `#22d3ee` / `#0b63a8`             | Aksen informasi/mobilitas (`-strong` untuk teks/ikon non-fill)                       |
| `--tangerine`                        | `#f06a1a`                         | Aksen tempo (selalu disertai label/ikon, tidak dipakai sendirian sebagai peringatan) |
| `--success` / `--success-strong`     | `#10b981` / `#059669`             | Status selesai/aman                                                                  |
| `--warning` / `--warning-strong`     | `#f59e0b` / `#b45309`             | Status perhatian/kelelahan ringan                                                    |
| `--danger` / `--on-danger`           | `#dc2626` / `#ffffff`             | Risiko tinggi / error / tombol bahaya                                                |

### 2.2 Mode Gelap (`[data-theme="dark"]` — OLED Pitch-Black × Electric Cyan × Violet)

| Token CSS                              | Hex                               | Peran                                                       |
| :------------------------------------- | :-------------------------------- | :---------------------------------------------------------- |
| `--background`                         | `#000000`                         | L0 · Kanvas OLED murni (selaras FR-29)                      |
| `--surface`                            | `#0e1218`                         | L1 · Permukaan hero & sheet Fajar Telemetri                 |
| `--surface-2`                          | `#151a22`                         | L2 · Input & sub-permukaan                                  |
| `--surface-3`                          | `#1c222c`                         | L3 · Elemen aktif / kontainer media                         |
| `--border` / `--border-strong`         | `#222a36` / `#606e87`             | Garis tepi halus & tegas                                    |
| `--foreground` / `--muted` / `--ink`   | `#edf1f6` / `#98a5b6` / `#07090d` | Teks utama, muted, dan teks di atas fill terang             |
| `--primary` / `--on-primary`           | `#edf1f6` / `#07090d`             | CTA utama netral terang (teks selalu `--on-primary`)        |
| `--accent` / `--on-accent`             | `#38c6f4` / `#07090d`             | Aksen telemetri (nav aktif, fokus ring, cincin, grafik)     |
| `--secondary` / `--on-secondary`       | `#9b8cff` / `#07090d`             | Aksen violet lembut (Prediksi Lomba & seri sekunder)        |
| `--volt`                               | `#38bdf8`                         | Badge aksen Sky Azure (teks selalu `--ink`)                 |
| `--aqua` / `--aqua-strong`             | `#38c6f4` / `#38c6f4`             | Aksen informasi & garis pembanding                          |
| `--tangerine`                          | `#ff8a3d`                         | Aksen tempo (selalu disertai label/ikon)                    |
| `--success` / `--warning` / `--danger` | `#10b981` / `#f59e0b` / `#dc2626` | Status aman, perhatian, dan risiko tinggi/bahaya            |
| `--zone-easy` / `--zone-steady`        | `#10b981` / `#fbbf24`             | Zona Santai & Zona Stabil / Marathon                        |
| `--zone-tempo` / `--zone-hard`         | `#fb923c` / `#fb7185`             | Zona Ambang Tempo & Zona Cepat / Interval                   |
| `--zone-strength` / `--zone-mobility`  | `#60a5fa` / `#2dd4bf`             | Kekuatan (biru terpisah dari `--accent`) & Mobilitas (teal) |

### 2.3 Tipografi (`app/layout.tsx` & `app/globals.css`)

Untuk menjaga anggaran performa (JS awal `< 200 KB` & unduhan font minimal), **seluruh aplikasi hanya memuat 1 keluarga font (`Plus Jakarta Sans`)**:

| Peran CSS        | Font (`next/font/google`)                 | Bobot Diizinkan                   | Pemakaian                                                     |
| :--------------- | :---------------------------------------- | :-------------------------------- | :------------------------------------------------------------ |
| `--font-display` | `Plus Jakarta Sans` (alias `--font-sans`) | `700`, `800`                      | Judul halaman, judul kartu, angka hero (`3rem–4rem`)          |
| `--font-sans`    | `Plus Jakarta Sans`                       | `400`, `500`, `600`, `700`, `800` | Teks UI, judul section _sentence case_, paragraf Coach, form  |
| `--font-mono`    | `Plus Jakarta Sans` (`tabular-nums`)      | `500`, `600`, `700`               | Pace, jarak, durasi, denyut jantung, metrik kebugaran sejajar |

### 2.4 Aturan Kontras, Aksesibilitas Warna & Pembedaan Status

1. **Verifikasi Otomatis WCAG 2.1 AA:** Seluruh pasangan utama di kedua tema diverifikasi oleh [tests/contrast.test.ts](./tests/contrast.test.ts) dan dicatat di [docs/design-notes.md](./docs/design-notes.md) (`≥ 4.5:1` teks normal, `≥ 3.0:1` elemen grafis/zona non-teks).
2. **Aturan `--volt` & Fill Terang pada Mode Terang:** Token `--volt` (`#38bdf8`) maupun chip zona terang (`--zone-easy`, `--zone-steady`, `--zone-tempo`, `--warning`) **dilarang** digunakan sebagai teks di atas latar terang (`#f8fafc` / `#ffffff`). Teks di atasnya wajib `--ink` (`#0f172a`), sedangkan ikon/garis non-teks di latar terang wajib memakai varian `-strong` (`--zone-*-strong`, `--warning-strong`, `--success-strong`).
3. **Larangan Warna sebagai Satu-satunya Penanda (Aman Buta Warna):** Setiap zona latihan dan status peringatan **wajib** disertai ikon Lucide atau label teks eksplisit (`Lari Santai`, `Lari Tempo`, `Long Run`, `Kekuatan`, `Perhatian`, `Perlu Istirahat`), sehingga aksen oranye/amber untuk **Tempo** tidak pernah tertukar dengan status **Peringatan**.

### 2.5 Bentuk, Radius, Spasi & Disiplin Komponen KORA (`R-10`, `R-11`, `R-13`)

- **R-10 · Disiplin Glassmorphism:** Efek kaca (`backdrop-filter`) dibatasi maksimal `12px` (`backdrop-blur-md`) dan dicadangkan hanya untuk navigasi mengambang (`TopNav` desktop & `BottomNav` dock mobile) serta overlay `Sheet`. Kartu konten (`BentoCard`) memakai permukaan solid bersih dengan border tipis tanpa blur menumpuk.
- **R-11 · Hierarki Sudut / Radius & Tinggi Kontrol:**
  - `BentoCard`: `1.25rem` (`20px`); sub-kartu: `1.125rem` (`18px`); `Sheet` bottom: `2rem`.
  - Seluruh tombol aksi, toolbar kontrol (`ToolbarButton`), tab bersegmen (`SegmentedTabs`), dan input memakai `--radius-btn` (`0.75rem` / `12px`, `rounded-xl`) dengan tinggi seragam **`44px`** agar target sentuh WCAG terpenuhi dan sejajar dalam satu baris.
  - Bentuk kapsul penuh (**`rounded-full`**, `9999px`) dicadangkan khusus untuk chip/badge status (`StickerChip`, minimal `28px` tinggi) dan indikator pil aktif navbar.
- **R-13 · Disiplin Glow:** Pendaran cahaya (_glow_) dicadangkan hanya untuk CTA fokus kritis; kartu dan tombol reguler memakai elevasi bayangan halus (`--shadow-card`, `--shadow-elevated`).
- **Gerak & `prefers-reduced-motion`:** Animasi transisi kapsul navbar memakai fisika _spring_ lembut (`NAV_INDICATOR_SPRING`) via `LazyMotion` (`domAnimation`) pada compositor; seluruh gerak spasial otomatis dinonaktifkan saat `prefers-reduced-motion: reduce` aktif, dan animasi gerakan latihan (`ExerciseIllustration`) menyediakan tombol Jeda/Putar manual. Tidak ada confetti atau animasi dekoratif berulang.

### 2.6 Logo, Ikon & Aset Gerakan Latihan

- **Logo & Tanda Merek (`CadenzaMark`, `CadenzaLogo`):** Tersedia di `components/ui/cadenza-logo.tsx`. Tanda berupa huruf `C` dari dua lajur lintasan (`stroke-foreground` penuh + `opacity-50`) dan satu titik detak beraksen (`fill-accent`), dipasangkan dengan wordmark huruf kecil `"cadenza"` dalam `Plus Jakarta Sans` bobot `800` (`font-extrabold`, `tracking-[-0.045em]`). Dilarang mengganti kembali dengan logo batang lama atau menaruh hex literal di komponen.
- **Ikon Navigasi & UI:** `lucide-react` saja (`Sun` untuk tab **Hari Ini**, `CalendarDays` untuk **Rencana**, `TrendingUp` untuk **Progres**, `User` untuk **Profil**); **dilarang keras** menggunakan emoji atau emoticon di komponen, toast, copy Coach, atau placeholder.
- **Demonstrasi Gerakan:** Foto/visual atlet manusia berurutan posisi awal ↔ posisi puncak di `public/exercises/*` (bukan gambar stickman). Dimuat eager (`unoptimized`, `loading="eager"`) pada [exercise-illustration.tsx](./components/exercises/exercise-illustration.tsx) agar langsung terlihat di dalam drawer maupun kartu sesi.

---

## 3. Komponen Dasar & Pola Layar Utama

- **Komponen UI Inti (Reusable di `components/ui/`):**
  - `TopNav` (sticky floating desktop nav memakai `<CadenzaLogo size={28} />` + tab ber-animasi kapsul geser `layoutId` memakai `--accent`), `BottomNav` (dock kapsul melayang 4 tab sejajar dengan ikon `Sun` untuk Hari Ini), `AppHeader` (tajuk halaman dengan `<CadenzaLogo size={20} />` di mobile), `CadenzaMark` / `CadenzaLogo` (identitas merek)
  - `HeroSpotlight` (kartu fokus utama radial-accent `rounded-3xl` tunggal per layar), `TelemetrySection` (bagian terbuka berpemisah garis tipis `border-t` dengan tajuk _sentence case_), `CalloutNote` (catatan panduan bergaris kiri `border-l-2`)
  - `Button` (`primary` netral tinta, `focus-visible:ring-accent`), `ToolbarButton` (`h-[44px] rounded-xl`), `SegmentedTabs` (`h-[44px] rounded-xl`), `ChoicePill` (`rounded-full`, `min-h-[44px]`, `aria-pressed` untuk filter & pilihan opsi), `CustomDropdown` (dropdown seragam ber-pencarian & pilihan aktif `--accent`), `DatePicker`, `Input`, `Textarea`
  - `MetricRowList` (daftar metrik berpemisah garis `<dl>`), `BentoCard` (untuk hero sekunder, keadaan kosong, atau media berbingkai), `StickerChip` (`rounded-full`), `ProgressRing` (`--accent`), `Sheet` (Vaul / Radix Dialog dengan Esc & focus trap), `Toast` (Sonner), `Skeleton`
- **Layar Aplikasi:**
  - `/login`: Form autentikasi Email + Sandi / Tautan Ajaib + pratinjau ritme beban mingguan bebas singkatan.
  - `/onboarding`: Wizard 5 langkah satu fokus per layar, kartu pilihan berbingkai `--accent` saat aktif, indikator 5 segmen `--accent`, pemilih zona HR jam tangan maupun mode Kecepatan murni, dan ringkasan 12 aturan.
  - `/today`: Satu Hero Sesi focal ber-spotlight radial di kiri, daftar harian berpemisah garis (Coach, Konsistensi Mingguan, Jam Lari Terbaik, Pemulihan Pagi `<dl>`, Cek Ulang Zona) di kanan, serta Strip 7 Hari lebar penuh dengan `ProgressRing` inline di bawah.
  - `/plan`: Kepala minggu menonjol (`Minggu N`), bar progres `--accent`, agenda 7-hari Senin–Minggu berpemisah garis dengan bingkai aksen hari ini, panel kanan hitung mundur Lomba Utama & Kelola Multi-Race, serta kalender bulan penuh.
  - `/plan/[sessionId]`: Hero Sesi focal radial + angka jarak besar + target terbuka berpemisah garis, timeline langkah tanpa kotak (`StepList`), `IntensityBar`, Perencana Hari Lomba (`FR-51`/`FR-52`), Penjelasan Coach, Pertanyaan Cepat Coach, Kalkulator Cuaca Tropis, ekspor `.FIT`/`.ZWO` & push Intervals, serta pustaka latihan gerak atlet manusia.
  - `/progress`: Satu Hero Verdict radial dengan `ProgressRing`, Total Lari/Jarak (`<dl>`), 4 sinyal evaluasi berpemisah garis, grafik batang ganda & tren Kecepatan vs Detak Jantung dengan alternatif tabel aksesibel, Peta Kalender 12 Minggu, dan gerbang Rekap Lomba.
  - `/progress/races`: Hero perjalanan lomba radial (`HeroSpotlight`) dengan statistik terbuka `text-3xl sm:text-4xl whitespace-nowrap`, daftar Rekor Pribadi (`5K · 10K · 21K`) berpemisah garis, filter kategori (`ChoicePill`), grafik perkembangan waktu lomba SVG (`<title>` tunggal), dan lini masa tiap lomba tanpa kotak bertumpuk.
  - `/profile`: Kolom kiri berpemisah garis berisi Zona Detak Jantung `<dl>` 4 baris, Domisili & Zona Waktu, Izin Notifikasi Web Push, Instal PWA, serta baris footer ringkas akun & keluar (tanpa kartu Sesi Aktif berlebih); kolom kanan berisi Impor `.fit/.gpx/.tcx` sebagai spotlight utama, hub Intervals.icu, pengaturan lanjutan terlipat (`<details>`) untuk sinkronisasi Apple Watch & Shortcuts, Strava opsional, dan daftar aktivitas terakhir berpemisah garis.

---

## 4. PWA & Anti-Pola

- **PWA Visual & Favicon:** `theme_color` = `#000000` dan `background_color` = `#000000` (`lib/pwa/constants.ts`, disamakan dengan kanvas `--background` mode gelap agar tidak terjadi kilatan warna saat splash). Ikon PWA (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png` dengan safe-zone 80%, `cadenza-icon.svg`, `icon-light.svg`, `icon-maskable.svg`) disimpan di `public/icons/`, dan favicon Next.js berada di `app/icon.svg`.
- **Anti-Pola (Dilarang):**
  - Menulis nilai hex di komponen JSX/TSX di luar `app/globals.css`.
  - Memakai teks terang/Volt di atas latar terang, atau memakai `--primary` sebagai warna fokus/aksen aktif menggantikan `--accent`.
  - Membuat judul bagian bergaya huruf kapital ber-spasi (`tracking-wider uppercase`) atau menumpuk `BentoCard` di dalam `BentoCard`.
  - Mengandalkan warna saja tanpa ikon/teks untuk membedakan zona latihan dan peringatan.
  - Menggunakan emoji di UI, atau gamifikasi streak harian/XP yang mendorong pengguna memaksakan diri saat sakit/lelah.
