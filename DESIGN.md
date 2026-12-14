# DESIGN.md — Design System Cadenza (v0.5 · Penyelarasan KORA: Cyan × Violet & Anti-Slop)

> Versi 0.5 (Sumber kebenaran tunggal UI & token desain). Selaras dengan [app/globals.css](./app/globals.css), [app/layout.tsx](./app/layout.tsx), dan [docs/design-notes.md](./docs/design-notes.md).
>
> Agent: token CSS di bawah adalah satu-satunya sumber gaya. Dilarang menulis hex langsung di komponen TSX atau menambah keluarga font di luar dokumen ini. Gunakan komponen reusable (`StickerChip`, `ToolbarButton`, `SegmentedTabs`, `Button`, `BentoCard`) agar tidak ada inkonsistensi antar halaman.

---

## 1. Arah Visual

**Nama konsep:** _KORA Athletic Telemetry_ (OLED Pitch-Black + Electric Cyan × Royal Violet pada mode gelap; Cool Ice-Slate + Deep Ocean pada mode terang).  
**Kata kunci:** bersih, kontras AA+, bento terstruktur, sticker chip tegas, bebas emoticon/emoji (hanya ikon Lucide), dan bukan tampilan template generik.

Prinsip utama:

1. **Permukaan bertingkat (L0–L3):** Kanvas (`--background`) → Kartu utama (`--surface`) → Sub-kartu & input (`--surface-2`) → Elemen aktif (`--surface-3`).
2. **Angka presisi sebagai bintang:** Jarak, pace, detak jantung, dan metrik beban memakai `tabular-nums` yang rapi sejajar.
3. **Bento adaptif tanpa tekanan berlebih:** Fokus pada _Konsistensi Mingguan_, kesiapan pemulihan, dan target sesi harian; tidak ada sistem XP/Level, confetti, atau streak harian yang memaksa lari saat lelah.
4. **Satu aturan responsif:** Mobile-first (`360 px` dan `430 px`) dengan `BottomNav` aman dari _notch/home indicator_, serta header ringkas rapi di desktop (`≥ 1024 px`).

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

| Token CSS                            | Hex                               | Peran                                                      |
| :----------------------------------- | :-------------------------------- | :--------------------------------------------------------- |
| `--background`                       | `#000000`                         | L0 · Kanvas OLED murni (selaras FR-29)                     |
| `--surface`                          | `#0e1218`                         | L1 · Permukaan hero & sheet Fajar Telemetri                |
| `--surface-2`                        | `#151a22`                         | L2 · Input & sub-permukaan                                 |
| `--surface-3`                        | `#1c222c`                         | L3 · Elemen aktif / kontainer media                        |
| `--border` / `--border-strong`       | `#222a36` / `#606e87`             | Garis tepi halus & tegas                                   |
| `--foreground` / `--muted` / `--ink` | `#edf1f6` / `#98a5b6` / `#07090d` | Teks utama, muted, dan teks di atas fill terang            |
| `--primary` / `--on-primary`         | `#edf1f6` / `#07090d`             | CTA utama netral terang (teks selalu `--on-primary`)       |
| `--accent` / `--on-accent`           | `#38c6f4` / `#07090d`             | Aksen telemetri (nav aktif, cincin progres, fokus, grafik) |
| `--secondary` / `--on-secondary`     | `#9b8cff` / `#07090d`             | Aksen violet lembut (Prediksi Lomba & seri sekunder)       |
| `--volt`                             | `#38bdf8`                         | Badge aksen Sky Azure (teks selalu `--ink`)                |

### 2.3 Tipografi (`app/layout.tsx` & `app/globals.css`)

Untuk menjaga anggaran performa (JS awal `< 200 KB` & unduhan font minimal), **seluruh aplikasi hanya memuat 1 keluarga font (`Plus Jakarta Sans`)**:

| Peran CSS        | Font (`next/font/google`)                 | Bobot Diizinkan                   | Pemakaian                                               |
| :--------------- | :---------------------------------------- | :-------------------------------- | :------------------------------------------------------ |
| `--font-display` | `Plus Jakarta Sans` (alias `--font-sans`) | `700`, `800`                      | Judul halaman, judul kartu, angka hero (`3,5rem–4rem`)  |
| `--font-sans`    | `Plus Jakarta Sans`                       | `400`, `500`, `600`, `700`, `800` | Teks UI, paragraf Coach, tombol, label form             |
| `--font-mono`    | `Plus Jakarta Sans` (`tabular-nums`)      | `500`, `600`, `700`               | Pace, jarak, durasi, denyut jantung, metrik CTL/ATL/TSB |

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

### 2.6 Ikon & Aset Gerakan Latihan

- **Ikon:** `lucide-react` saja; **dilarang keras** menggunakan emoji atau emoticon di komponen, toast, copy Coach, atau placeholder.
- **Demonstrasi Gerakan:** Foto/visual atlet manusia berurutan posisi awal ↔ posisi puncak di `public/exercises/*` (bukan gambar stickman). Dimuat eager (`unoptimized`, `loading="eager"`) pada [exercise-illustration.tsx](./components/exercises/exercise-illustration.tsx) agar langsung terlihat di dalam drawer maupun kartu sesi.

---

## 3. Komponen Dasar & Pola Layar Utama

- **Komponen UI Inti (Reusable):** `TopNav` (sticky floating desktop nav ber-animasi kapsul geser `layoutId`), `BottomNav` (dock kapsul melayang 4 tab sejajar), `AppHeader` (tajuk halaman), `Button`, `ToolbarButton` (`h-[44px] rounded-xl`), `SegmentedTabs` (`h-[44px] rounded-xl` ber-animasi), `BentoCard`, `StickerChip` (`rounded-full`), `StatBlock`, `Sheet` (Vaul / Radix Dialog dengan Esc & focus trap), `Toast` (Sonner), `Skeleton`, `CustomDropdown`, `DatePicker`.
- **Layar Aplikasi:**
  - `/onboarding`: Wizard 5 langkah satu fokus per layar, ringkasan 12 aturan, pemilih zona HR jam tangan maupun mode Pace murni.
  - `/today`: SessionHero, kartu konsistensi mingguan, ringkasan Coach harian, Strip 7 Hari, ProgressRing mingguan, serta tombol cepat **Mode Sakit / Cedera** & banner **Pemulihan Pasca-Lomba**.
  - `/plan`: Agenda 7-hari berurutan (termasuk hari istirahat & Kekuatan/Mobilitas yang dipasangkan ke hari Easy Run), filter kategori, dan kalender bulan.
  - `/plan/[sessionId]`: Rincian langkah (`StepList`), `IntensityBar`, Target Detak Jantung + Pace + Skala Usaha, kalkulator cuaca tropis, ekspor workout, aksi log/pindah/lewati/tukar, dan pustaka latihan.
  - `/progress`: Analitik tanpa mewajibkan rencana aktif (Daya Tahan/Beban/Kesiapan, Tren Pace vs HR, Konsistensi 12 Minggu, Distribusi Zona Detak Jantung 180 hari, Kapasitas Aerobik VO2max, Prediksi Lomba + alternatif tabel aksesibel).
  - `/profile`: Akun privat RLS, kartu Zona Detak Jantung Jam Tangan, impor `.fit/.gpx/.tcx`, hub Intervals.icu & Strava (opsional), notifikasi Web Push (termasuk panduan instalasi iOS), dan install PWA.

---

## 4. PWA & Anti-Pola

- **PWA Visual:** `theme_color` = `#000000` dan `background_color` = `#000000` (`lib/pwa/constants.ts`, disamakan dengan kanvas `--background` mode gelap agar tidak terjadi kilatan warna saat splash), ikon maskable 80% safe-zone di `public/icons/`.
- **Anti-Pola (Dilarang):**
  - Menulis nilai hex di komponen JSX/TSX di luar `app/globals.css`.
  - Memakai teks terang/Volt di atas latar terang.
  - Mengandalkan warna saja tanpa ikon/teks untuk membedakan zona latihan dan peringatan.
  - Menggunakan emoji di UI, atau gamifikasi streak harian/XP yang mendorong pengguna memaksakan diri saat sakit/lelah.
