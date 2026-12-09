# DESIGN.md — Design System Cadenza (v0.4 — Penyelarasan KORA: Cyan × Violet)

> Versi 0.4. Sumber kebenaran tunggal token CSS, tipografi, komponen, dan aksesibilitas Cadenza. Selaras dengan [globals.css](app/globals.css), [layout.tsx](app/layout.tsx), dan [design-notes.md](docs/design-notes.md).
>
> Agent: token di bawah adalah satu-satunya sumber gaya. Jangan menambah warna hex di luar `app/globals.css`.

## 1. Arah visual

**Nama konsep:** _KORA Athletic Telemetry_ (OLED Pitch-Black + Cyan × Royal Violet di mode gelap; Cool Ice-Slate + Deep Ocean di mode terang).
**Kata kunci:** bersih, kontras AA+, bento terstruktur, sticker chip tegas, zero emoji (ikon Lucide), zero template AI.

Prinsip utama:

1. **Permukaan bertingkat (L0–L3):** Latar kanvas → Kartu (`surface`) → Input/sub-kartu (`surface-2`) → Elemen aktif (`surface-3`).
2. **Angka presisi sebagai pusat perhatian:** Jarak, pace, TRIMP, dan CTL/ATL/TSB memakai `JetBrains Mono` (`tabular-nums`).
3. **Bento terstruktur:** Beranda memakai tata letak bento adaptif (SessionHero + Streak + Konsistensi + Coach + WeekStrip + Ring).
4. **Mode Web & Web App:** Mendukung tampilan Web desktop (top nav bar, max-w-4xl) dan PWA App mobile (BottomNav fixed safe-area).

## 2. Design tokens (Sinkron dengan `app/globals.css`)

### 2.1 Mode Terang (`:root` — Cool Ice-Slate × Deep Ocean × Royal Violet)

| Token CSS                              | Hex                               | Peran                                 |
| :------------------------------------- | :-------------------------------- | :------------------------------------ |
| `--background`                         | `#f8fafc`                         | L0 · Kanvas utama                     |
| `--surface`                            | `#ffffff`                         | L1 · Kartu & sheet                    |
| `--surface-2`                          | `#f1f5f9`                         | L2 · Input & kartu dalam              |
| `--surface-3`                          | `#e2e8f0`                         | L3 · Hover / status aktif             |
| `--border` / `--border-strong`         | `#e2e8f0` / `#0f172a`             | Garis tepi halus & tegas              |
| `--foreground` / `--muted` / `--ink`   | `#0f172a` / `#475569` / `#0f172a` | Teks utama, sekunder, & teks sticker  |
| `--primary` / `--on-primary`           | `#0369a1` / `#ffffff`             | CTA utama Deep Ocean                  |
| `--secondary` / `--on-secondary`       | `#7c3aed` / `#ffffff`             | Aksen Royal Violet                    |
| `--volt`                               | `#38bdf8`                         | Badge Sky Azure (teks selalu `--ink`) |
| `--success` / `--warning` / `--danger` | `#10b981` / `#f59e0b` / `#dc2626` | Status sistem & keselamatan           |

### 2.2 Mode Gelap (`[data-theme="dark"]` — OLED Pitch-Black × Electric Cyan × Violet)

| Token CSS                            | Hex                               | Peran                                |
| :----------------------------------- | :-------------------------------- | :----------------------------------- |
| `--background`                       | `#000000`                         | L0 · Kanvas OLED                     |
| `--surface`                          | `#0d0d11`                         | L1 · Kartu                           |
| `--surface-2`                        | `#141419`                         | L2 · Input & kartu dalam             |
| `--surface-3`                        | `#1c1c24`                         | L3 · Elemen aktif                    |
| `--border` / `--border-strong`       | `#232530` / `#3b3e52`             | Garis tepi bertingkat                |
| `--foreground` / `--muted` / `--ink` | `#ededed` / `#94a3b8` / `#060804` | Teks & kontras OLED                  |
| `--primary` / `--on-primary`         | `#00d1ff` / `#060804`             | CTA utama Electric Cyan              |
| `--secondary` / `--on-secondary`     | `#7c3aed` / `#ffffff`             | Aksen Royal Violet                   |
| `--volt`                             | `#38bdf8`                         | Badge aksen Sky Azure (teks `--ink`) |

### 2.3 Tipografi (`app/layout.tsx`)

| Peran                    | Font (`next/font/google`)                  | Pemakaian                                                  |
| :----------------------- | :----------------------------------------- | :--------------------------------------------------------- |
| **Display & Headings**   | `Plus Jakarta Sans` (700)                  | `--font-display`, judul kartu, angka hero                  |
| **Body / UI / Labels**   | `Plus Jakarta Sans` (400–800)              | `--font-sans`, tombol, label form, teks panduan            |
| **Data / Angka / Badge** | `JetBrains Mono` (400–700, `tabular-nums`) | `--font-mono`, pace, durasi, jarak, CTL/ATL/TSB, chip zona |

### 2.4 Bentuk, Radius & Aksesibilitas

- **Radius:** BentoCard `20px`; Button/Input/Calendar `rounded-xl` (12px); Sub-kartu `rounded-2xl` (16px); Sheet `rounded-t-[2rem]`.
- **Target sentuh:** Minimal `44px` (`Button`: `44px / 48px / 52px`).
- **Gerak & Motion:** Transisi cepat `150–300ms`, animasi gerakan latihan SVG 60fps menghormati `prefers-reduced-motion` dan memiliki tombol Jeda/Putar.
- **Tanpa Emoji:** Seluruh ikon memakai `lucide-react`.
- **Tanpa Sistem Level/XP:** Digantikan metrik Konsistensi Sesi, Efisiensi Aerobik, dan Kurva Beban Banister (CTL/ATL/TSB).
- **Aset Gerakan:** Animasi biomekanik SVG studio ([exercise-motion-svg.tsx](components/exercises/exercise-motion-svg.tsx)) sebagai panduan default dengan opsi foto referensi (`public/exercises/` dari `yuhonas/free-exercise-db`) di Detail Sheet.
- **PWA Theme:** `#0A0B0F` (`lib/pwa/constants.ts`).

---

## Arsip Spesifikasi Awal (v0.2 — Referensi Historis)

_(Bagian di bawah disimpan hanya sebagai arsip konsep awal; implementasi aktif wajib mengikuti bagian v0.4 di atas.)_

**Nama konsep:** _Neo-Pop Athletic_
**Kata kunci:** volt, glow, sticker, bento, bouncy, hype tapi tetap suportif.

Gen Z menyukai antarmuka yang punya kepribadian, terasa seperti "milikku", dan enak dibagikan ke Story. Prinsipnya:

1. **Berani tapi terkendali.** Satu warna dominan (Volt) + dua aksen. Warna lain hanya untuk status dan zona latihan.
2. **Angka jadi bintang.** Jarak, pace, dan streak tampil besar dengan font display yang tegas.
3. **Bento grid.** Beranda tersusun dari blok berbeda ukuran, bukan daftar kartu seragam.
4. **Rasa "sticker".** Chip, badge, dan kartu kunci punya border tegas dan sedikit rotasi/offset shadow, seperti stiker di laptop.
5. **Gerak yang memberi reward.** Confetti, count-up, dan pegas kecil saat berhasil; nol animasi dekoratif yang mengganggu.
6. **Shareable by default.** Setiap pencapaian punya kartu visual 9:16 siap dibagikan.
7. **Mobile-first, dark-first.** Light mode tetap lengkap dan tidak terasa "sisa".

Referensi rasa (bukan untuk ditiru persis): app olahraga bertema neon, kartu recap bergaya musik streaming, dan kartu sticker bergaya neo-brutalism.

## 2. Design tokens

### 2.1 Palet inti

| Nama              | Hex       | Peran                                           |
| ----------------- | --------- | ----------------------------------------------- |
| **Volt**          | `#C6FF3D` | Warna utama: CTA, sesi hari ini, progres        |
| **Hyper Violet**  | `#7B5CFF` | Aksen sekunder: strength, level, elemen "coach" |
| **Bubblegum**     | `#FF5CAA` | Aksen highlight: streak, badge, momen perayaan  |
| **Aqua Pop**      | `#2DE2E6` | Aksen dingin: mobility, info, gradien           |
| **Tangerine**     | `#FF8A3D` | Intensitas tempo, peringatan ringan             |
| **Midnight**      | `#0B0B12` | Latar gelap utama                               |
| **Lavender Mist** | `#F7F3FF` | Latar terang utama                              |
| **Ink**           | `#14102B` | Teks/border di mode terang, teks di atas Volt   |

Aturan pemakaian: **60% netral, 30% Volt, 10% aksen lain** di satu layar. Jangan menaruh tiga aksen di satu komponen kecuali kartu perayaan/recap.

### 2.2 Token CSS

```css
:root {
  /* Mode terang */
  --bg: #f7f3ff;
  --surface: #ffffff;
  --surface-2: #eee8ff;
  --border: #14102b; /* border tegas untuk gaya sticker */
  --text: #14102b;
  --text-muted: #5e5a78;

  --primary: #c6ff3d; /* Volt */
  --on-primary: #14102b; /* teks di atas Volt: selalu Ink */
  --secondary: #6a45ff; /* Violet versi terang (kontras lebih baik di latar putih) */
  --on-secondary: #ffffff;
  --highlight: #ff3d9a;
  --aqua: #00b8c4;
  --tangerine: #f06a1a;

  /* Status */
  --success: #16a66b;
  --warning: #e0a100;
  --danger: #e5344f;
  --info: #2f6fde;

  /* Intensitas sesi */
  --z-easy: #3ddc97;
  --z-steady: #ffd84d;
  --z-tempo: #ff8a3d;
  --z-hard: #ff4d6d;
  --z-strength: #7b5cff;
  --z-mobility: #2de2e6;
  --z-rest: #8b88a6;

  /* Gradien (pakai hemat) */
  --grad-volt: linear-gradient(135deg, #c6ff3d 0%, #2de2e6 100%);
  --grad-dusk: linear-gradient(135deg, #7b5cff 0%, #ff5caa 100%);
  --grad-heat: linear-gradient(135deg, #ff8a3d 0%, #ff5caa 100%);

  /* Sticker shadow */
  --shadow-sticker: 4px 4px 0 0 var(--border);
  --shadow-soft: 0 12px 32px rgba(20, 16, 43, 0.12);
}

[data-theme="dark"] {
  --bg: #0b0b12;
  --surface: #14141f;
  --surface-2: #1d1d2b;
  --border: #2e2e42;
  --text: #f5f3ff;
  --text-muted: #a6a3bd;

  --primary: #c6ff3d;
  --on-primary: #10130a;
  --secondary: #7b5cff;
  --on-secondary: #ffffff;
  --highlight: #ff5caa;
  --aqua: #2de2e6;
  --tangerine: #ff8a3d;

  --success: #3ddc97;
  --warning: #ffc940;
  --danger: #ff5470;
  --info: #4da3ff;

  --shadow-sticker:
    0 0 0 1px var(--border), 0 0 24px rgba(198, 255, 61, 0.18); /* glow, bukan offset */
  --shadow-soft: 0 16px 40px rgba(0, 0, 0, 0.5);
}
```

Catatan gaya per mode:

- **Gelap:** kartu memakai permukaan bertingkat + border tipis; elemen kunci diberi _glow_ Volt lembut.
- **Terang:** kartu kunci memakai **border 2 px Ink + offset shadow keras** (rasa sticker/neo-brutalism); kartu biasa cukup border tipis.
- Volt di latar terang **tidak dipakai sebagai warna teks**. Hanya sebagai isi (fill) dengan teks Ink.

### 2.3 Aturan kontras (wajib diverifikasi)

- Teks di atas Volt = **Ink**, tidak pernah putih.
- Teks kecil di latar gelap memakai `--text` atau `--text-muted`; jangan Violet gelap. Untuk teks berwarna violet di mode gelap pakai tint `#B9A8FF`.
- Teks biasa ≥ 4.5:1, teks besar/ikon penting ≥ 3:1. Verifikasi setiap pasangan warna dengan alat kontras (mis. WCAG checker) sebelum dipakai di produksi; angka hex di atas adalah titik awal.
- Warna tidak boleh jadi satu-satunya penanda: zona/status selalu disertai ikon atau label teks.

### 2.4 Tipografi

| Peran                           | Font                                         | Catatan                                                              |
| ------------------------------- | -------------------------------------------- | -------------------------------------------------------------------- |
| **Display** (judul, angka hero) | **Unbounded** (600–800)                      | Lebar, chunky, ber-karakter. Pakai hanya untuk judul dan angka besar |
| **Body / UI**                   | **Plus Jakarta Sans** (400–700)              | Dirancang dengan konteks Indonesia, sangat terbaca di layar kecil    |
| **Data / angka tabel**          | **JetBrains Mono** (500–700), `tabular-nums` | Pace, waktu, split                                                   |

Muat lewat `next/font` (self-host) dengan fallback `system-ui, sans-serif`. Bila performa terasa berat, kurangi bobot Unbounded ke satu (700).

Skala (rem): `xs 0.75 · sm 0.875 · base 1 · lg 1.125 · xl 1.5 · 2xl 2 · 3xl 2.75 · hero 4`.
Judul display: `line-height 1.05`, `letter-spacing -0.02em`. Body: `line-height 1.5`. Angka hero (mis. "8,0 km") boleh sampai `hero` dengan satuan kecil di sampingnya.

### 2.5 Bentuk

- Radius: `sm 10 · md 16 · lg 24 · xl 32 · full 999`. Bento card `lg–xl`; tombol dan chip `full`; input `md`.
- Border: 1 px (tipis) atau 2 px (sticker). Ketebalan konsisten per tingkat.
- Rotasi sticker: hanya untuk badge dan chip dekoratif, maksimum ±3°, jangan pada teks panjang atau elemen interaktif utama.

### 2.6 Spasi & grid

- Kelipatan 4 px: `4 8 12 16 20 24 32 48`.
- Bento grid mobile: 2 kolom, gap 12 px, margin layar 16 px. Ukuran blok: 1×1, 2×1, 2×2. Tablet 4 kolom, desktop 6 kolom.

### 2.7 Gerak & feedback

- Durasi: `120 ms` (mikro), `240 ms` (transisi), `420 ms` (perayaan). Easing pegas: `cubic-bezier(0.34, 1.56, 0.64, 1)` untuk elemen "muncul", `cubic-bezier(0.2, 0.8, 0.2, 1)` untuk transisi biasa.
- Momen reward: sesi selesai → cincin terisi + **confetti singkat (≤ 1,2 dtk)** + angka _count-up_; rencana dibuat → kartu rencana "pop in"; naik level → glow + badge.
- Tekan tombol: skala turun 0.97 + geser sticker shadow (efek "ditekan").
- Haptic: `navigator.vibrate(10)` singkat pada aksi penting (Android; abaikan bila tak didukung).
- `prefers-reduced-motion`: matikan confetti/pegas, ganti fade sederhana.

### 2.8 Ikon & ilustrasi

- Ikon: Lucide, stroke 2, ukuran 20/24, sudut membulat. **Dilarang memakai emoticon/emoji** di seluruh antarmuka maupun konten UI (termasuk pesan coach, badge, dan kartu share) — gunakan ikon Lucide saja agar konsisten dan aksesibel.
- Ilustrasi latihan: bentuk figur sederhana berbidang warna (flat) memakai warna zona; konsisten satu gaya.
- Maskot opsional: karakter kecil (mis. sepatu/kilat) untuk empty state dan perayaan. Tidak wajib di MVP.

## 3. Komponen inti

| Komponen             | Spesifikasi                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Button primary**   | Isi Volt, teks Ink, radius full, tinggi 52 px, sticker shadow (terang) / glow (gelap). Pressed: geser + shadow mengecil |
| **Button secondary** | Border 2 px, latar transparan; **Ghost** untuk aksi tersier                                                             |
| **BentoCard**        | Radius `lg`, padding 16, judul kecil muted + konten. Varian: `plain`, `volt`, `dusk` (gradien), `glass`                 |
| **SessionHero**      | Blok 2×2 di beranda: tipe sesi (chip warna zona), jarak/durasi sangat besar, pace target, tombol "Gas, lihat sesi"      |
| **StreakBadge**      | Api/kilat + jumlah minggu; animasi kecil saat bertambah                                                                 |
| **LevelBar**         | "Cadenza Level" + bilah XP tipis dengan label level                                                                     |
| **StickerChip**      | Label pendek (zona, badge, fase) dengan border dan sedikit rotasi opsional                                              |
| **WeekStrip**        | 7 hari; hari ini diberi lingkaran Volt; selesai = centang mint; terlewat = titik redup                                  |
| **IntensityBar**     | Profil sesi horizontal, warna per zona, bentuk batang membulat                                                          |
| **StepList**         | Langkah sesi dengan garis waktu vertikal berwarna zona                                                                  |
| **ProgressRing**     | Cincin tebal dengan ujung membulat; gradien Volt→Aqua                                                                   |
| **CoachBubble**      | Balon obrolan dengan avatar/ikon Coach (Violet), maksimum 3 kalimat, tanpa emoji                                        |
| **RecapCard**        | Kartu 9:16 untuk dibagikan (lihat bagian 5)                                                                             |
| **BottomNav**        | 4 tab (Hari Ini, Rencana, Progres, Kamu); tab aktif berupa pil Volt dengan label; ikon + label                          |
| **Sheet**            | Bottom sheet radius `xl`, handle jelas, swipe untuk menutup                                                             |
| **Toast/Banner**     | Bergaya sticker; status sync/offline/adaptasi                                                                           |
| **Skeleton**         | Bentuk sesuai konten, shimmer halus                                                                                     |
| **Empty state**      | Ilustrasi flat + satu kalimat + satu CTA                                                                                |

## 4. Layar

### 4.1 Onboarding — "Vibe check" 5 langkah

- Satu pertanyaan per layar, latar gelap dengan blob gradien halus di sudut, progres berupa 5 segmen Volt.
- Pilihan berupa **kartu besar yang bisa ditekan** (bukan dropdown), bersuara santai: "Baru mulai", "Udah rutin", "Kejar PB".
- Slider besar untuk jarak dan hari; hasil langsung terlihat ("Kamu akan lari 3× seminggu").
- Layar akhir: **"Rencana kamu siap"** — kartu ringkasan (jumlah minggu, sesi/minggu, puncak volume, hari lomba) dengan confetti singkat dan tombol "Mulai rencana".
- Screening PAR-Q dibuat ringan dan jelas, bukan formulir menakutkan.

### 4.2 Hari Ini (beranda, bento)

```
┌──────────────┬───────┐
│ SessionHero  │Streak │
│ (2x2)        ├───────┤
│              │Level  │
├──────────────┴───────┤
│ CoachBubble (2x1)    │
├──────────┬───────────┤
│ WeekStrip│ Progres   │
│ (2x1)    │ minggu 1x1│
└──────────┴───────────┘
```

Hari libur: SessionHero berganti menjadi kartu "Rest day" (tetap ada isi: tips pemulihan, mobility 10 menit opsional).

### 4.3 Rencana

Tampilan minggu (default) dan bulan. Header: chip fase (Base/Build/Peak/Taper) + hitung mundur "H-42 lomba". Sesi ditampilkan sebagai kartu dengan bilah zona di kiri. Tahan atau geser untuk pindah, lewati, tukar.

### 4.4 Detail sesi

Judul + baris "Kenapa sesi ini?", IntensityBar, StepList, target pace/RPE, tips, tombol "Tandai selesai" (primary) dan "Log manual". Bagian strength: gerakan bergaya kartu horizontal dengan set × repetisi.

### 4.5 Progres

Maksimum 4 blok bento: volume mingguan (bar), tren pace easy (garis), konsistensi 12 minggu (heatmap kotak), prediksi waktu lomba. Tiap blok punya satu kalimat kesimpulan bernada santai ("Volume kamu naik 8% — aman dan solid").

### 4.6 Kamu (profil)

Kartu identitas gaya sticker (nama, level, total km), target, zona pace, integrasi (Strava terhubung/putuskan), tema, notifikasi, bahasa, ekspor/hapus data.

## 5. Gamifikasi & fitur shareable

### 5.1 Prinsip aman (penting)

Gamifikasi tidak boleh mendorong latihan berlebihan.

- **Streak dihitung mingguan** (menyelesaikan mayoritas sesi rencana), bukan harian. **Hari istirahat dan minggu cutback tetap menjaga streak.**
- Tidak ada reward untuk "lari lebih banyak dari rencana".
- Badge menghargai konsistensi, pemulihan, dan hasil (bukan volume ekstrem).
- Level (XP) naik dari menyelesaikan sesi sesuai rencana, log RPE, dan sesi mobility/strength.

### 5.2 Contoh badge

"Minggu Pertama", "5 Minggu Konsisten", "Long Run Pertama", "Rest Day Juara" (mengikuti hari istirahat), "PB Baru", "Mobility Enjoyer".

### 5.3 RecapCard (untuk Story/status)

- Ukuran 1080×1920, digenerate di klien (canvas) atau server (OG image).
- Tema: latar `--bg` dengan blob gradien `--grad-dusk` atau `--grad-volt`, angka utama sangat besar (Unbounded), satu-dua stat pendukung, badge, logo kecil.
- Varian: setelah sesi, rekap mingguan, badge baru, hitung mundur lomba.
- Tombol "Bagikan" memakai Web Share API; fallback unduh gambar.
- Jangan menampilkan peta rute rumah/lokasi sensitif secara default (privasi); sediakan opsi.

## 6. Nada bahasa (UX writing)

- Bahasa Indonesia santai memakai "kamu", hangat, dan sedikit playful. **Bukan** dipenuhi slang; maksimal satu frasa gaul per layar agar tidak terasa dipaksakan dan tetap mudah dipahami semua orang.
- Kalimat pendek, kata kerja aktif, tanpa menggurui, tanpa rasa bersalah ("Nggak apa-apa skip, minggu ini kita sesuaikan").
- Angka konsisten: `5,2 km`, `5:30 /km`, `42 mnt`.

| Situasi           | Contoh                                                                       |
| ----------------- | ---------------------------------------------------------------------------- |
| Sesi easy         | "Santai aja hari ini. Pace ngobrol, bangun fondasi."                         |
| Sesi keras        | "Hari kerja keras. Warm-up yang bener dulu ya."                              |
| Selesai           | "Kelar! Sesi ke-12 masuk. Badan kamu makin siap."                            |
| Terlewat          | "Kelewat? Aman. Kita geser dan lanjut tanpa ngebut."                         |
| Rest day          | "Istirahat itu bagian dari latihan. Beneran."                                |
| Peringatan risiko | "Beberapa sesi terasa berat berturut-turut. Yuk turunin dulu intensitasnya." |
| Nyeri             | "Kalau nyerinya bukan pegal biasa, stop dulu dan cek ke tenaga kesehatan."   |

Hindari: bahasa toxic-positivity, "no pain no gain", body-shaming, klaim medis, dan perbandingan dengan pengguna lain.

## 7. Aksesibilitas

- WCAG 2.2 AA; fokus terlihat (ring 3 px Volt/Violet dengan offset), urutan tab logis.
- Target sentuh ≥ 44 px, jarak ≥ 8 px.
- Ukuran teks mengikuti pengaturan sistem (rem).
- Efek glow dan gradien tidak boleh menurunkan kontras teks di atasnya; teks di atas gradien memakai Ink atau putih sesuai hasil uji kontras.
- Confetti/animasi bisa dimatikan (reduced motion + pengaturan di aplikasi).
- Grafik punya ringkasan teks dan tabel alternatif; WeekStrip punya label lengkap untuk pembaca layar.
- Uji buta warna: zona latihan memakai ikon/label selain warna.

## 8. PWA visual

- `theme_color` = `#0B0B12`; `background_color` sama.
- Ikon: monogram "C" chunky berwarna Volt di atas Midnight, dengan aksen garis lintasan; versi maskable dengan safe zone 80%.
- Splash: latar Midnight, logo Volt dengan glow halus.
- Safe-area insets untuk notch dan home indicator; BottomNav memperhitungkan `env(safe-area-inset-bottom)`.
- Status bar iOS gaya `black-translucent`.

## 9. Anti-pola

- Menaruh semua warna aksen sekaligus tanpa hierarki.
- Teks Volt di atas latar terang; teks putih di atas Volt.
- Gradien pada semua kartu (gradien hanya untuk momen kunci).
- Emoji sebagai ikon navigasi.
- Rotasi/miring pada elemen yang harus dibaca cepat atau ditekan.
- Animasi berulang tanpa fungsi, confetti yang lama dan menutupi konten.
- Gamifikasi yang menekan pengguna untuk lari tanpa istirahat.
- Slang berlebihan atau nada menggurui.
- Tampilan "template AI" serba kartu seragam tanpa hierarki bento.

## 10. Catatan implementasi untuk agent

- Petakan token ke Tailwind theme (`colors`, `borderRadius`, `boxShadow`, `fontFamily`) dan CSS variables; jangan menulis hex langsung di komponen.
- Sediakan halaman `/styleguide` yang menampilkan palet, tipografi, semua komponen, dan kedua mode (terang/gelap).
- Uji dulu kombinasi warna teks/latar dengan alat kontras, lalu catat hasilnya di `docs/design-notes.md`.
- Bangun dulu: Button, BentoCard, StickerChip, SessionHero, WeekStrip, BottomNav, CoachBubble, ProgressRing. Komponen gamifikasi dan RecapCard di fase berikutnya.

## 11. Perubahan dari v0.1

- Palet: krem + oranye → Midnight/Lavender + Volt, Violet, Bubblegum, Aqua.
- Font: Bricolage Grotesque + DM Sans → Unbounded + Plus Jakarta Sans.
- Layout beranda: kartu vertikal → bento grid.
- Ditambah: gamifikasi aman, RecapCard shareable, aturan nada bahasa Gen Z, gerak berbasis reward.
- Dipertahankan: mobile-first, aksesibilitas AA, PWA, dan prinsip satu aksi utama per layar.

## 12. Brand: Cadenza

**Makna nama.** _Cadenza_ adalah istilah musik untuk bagian solo yang bebas dan penuh ekspresi, dan bunyinya dekat dengan _cadence_ (irama langkah per menit). Artinya: lari yang punya ritme dan kepribadian kamu sendiri.

**Tagline (pilih satu, uji ke calon pengguna)**

- EN: _"Find your rhythm."_ / _"Every step in rhythm."_
- ID: _"Temukan ritme larimu."_ / _"Lari sesuai iramamu."_

**Wordmark:** `cadenza` huruf kecil, Unbounded 700, letter-spacing -0.02em. Titik/aksen kecil berwarna Volt sebagai "ketukan" (mis. di atas huruf "z" atau sebagai titik akhir).

**Monogram / ikon PWA:** huruf "C" berupa busur terbuka (mengingatkan lintasan lari dan gelombang suara), dengan tiga batang pendek berbeda tinggi di ujung busur (kesan equalizer/irama langkah). Warna Volt di atas Midnight; versi terang: Ink di atas Volt. Sediakan versi maskable dengan safe zone 80%.

**Kosakata brand (opsional, pakai hemat, jangan sampai membingungkan):**

| Fitur           | Istilah brand   | Catatan                                                     |
| --------------- | --------------- | ----------------------------------------------------------- |
| Rencana latihan | Rencana (tetap) | Jangan diganti agar jelas                                   |
| Streak mingguan | Streak          | Tetap istilah umum                                          |
| Level           | Cadenza Level   | Nama level: Warm-up, Groove, Flow, Crescendo                |
| Badge PB        | Encore          | Metafora "tampil ulang" saat PB baru                        |
| Kartu recap     | Recap           | Bisa diberi label "Setlist minggu ini" untuk rekap mingguan |

**Nada tambahan:** boleh memakai metafora ritme secara ringan ("ketemu ritme", "tempo pas"), maksimal satu per layar dan tidak menggantikan kejelasan instruksi.

**Cek sebelum dipakai publik:** ketersediaan domain (.app/.run/.co), App Store/Play Store, akun sosial media, dan pencarian merek (termasuk DJKI). Belum diverifikasi.
