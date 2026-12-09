# PRD — Cadenza: AI Running Coach PWA

> Versi 0.2 · Dokumen ini adalah sumber kebenaran produk (diperbarui sesuai implementasi aktif v0.1–v0.3). Agent (Antigravity) wajib membaca file ini + `AGENTS.md` sebelum mengerjakan tugas apa pun.

## 1. Ringkasan

Cadenza adalah website sekaligus Progressive Web App (PWA) yang berperan sebagai pelatih lari pribadi. Pengguna memasukkan level kebugaran, jadwal mingguan, dan target (mis. 10K sub-55 menit, half marathon), lalu aplikasi menyusun rencana latihan terpersonalisasi, menyesuaikannya berdasarkan aktivitas yang benar-benar dilakukan, dan memberi saran harian.

Referensi produk: Runna (rencana adaptif, integrasi jam tangan, strength & mobility).

## 2. Masalah

1. Rencana lari generik (PDF/template) tidak menyesuaikan jadwal dan kondisi nyata pelari.
2. Pelari pemula–menengah sering cedera atau burnout karena menambah beban terlalu cepat.
3. Data dari jam tangan dan Strava banyak, tapi tidak diterjemahkan menjadi keputusan latihan.
4. Latihan kekuatan dan mobilitas sering diabaikan karena tidak terintegrasi dengan rencana lari.

## 3. Target pengguna

| Persona             | Deskripsi                               | Kebutuhan utama                                                |
| ------------------- | --------------------------------------- | -------------------------------------------------------------- |
| **Pemula (Rani)**   | Baru mulai lari, ingin finish 5K/10K    | Bimbingan bertahap, run/walk, aman dari cedera                 |
| **Menengah (Budi)** | Lari rutin 3–4x/minggu, ingin PB 10K/HM | Pace zone akurat, sesi kualitas (tempo, interval), adaptasi    |
| **Sibuk (Dewi)**    | Pekerja dengan jadwal padat             | Jadwal fleksibel, sesi bisa dipindah, rencana tetap masuk akal |

Fase awal: pengguna tunggal (pembuat aplikasi), didesain agar bisa multi-user.

## 4. Tujuan & non-tujuan

**Tujuan (MVP)**

- G1. Onboarding < 3 menit menghasilkan rencana latihan lengkap sampai hari lomba.
- G2. Rencana beradaptasi otomatis saat sesi terlewat atau beban aktual berbeda dari rencana.
- G3. Sinkronisasi aktivitas & zona detak jantung otomatis dari smartwatch (Garmin, COROS, Polar, Suunto, dll.) melalui integrasi gratis Intervals.icu + impor file `.fit`/`.gpx`/`.tcx` (serta Strava OAuth opsional).
- G4. Dapat di-install sebagai PWA dan berguna secara offline (lihat rencana hari ini).

**Non-tujuan (MVP)**

- Bukan aplikasi pelacak GPS realtime saat lari (pakai jam tangan/aplikasi lain).
- Bukan pengganti dokter/fisioterapis; tidak memberi diagnosis medis.
- Belum ada fitur sosial, komunitas, atau pembayaran.
- Belum ada aplikasi native (iOS/Android).

## 5. Cakupan per fase

| Fase           | Isi                                                                                                                                                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **MVP (v0.1)** | Auth, onboarding 5 langkah (target, level, jadwal, ritme & zona detak jantung, ringkasan), generator rencana (5K/10K/HM/Marathon), kalender 7 hari, detail sesi, log manual, zona pace & detak jantung smartwatch, sync Intervals.icu & Strava (opsional) + impor `.fit`/`.gpx`/`.tcx`, PWA install + offline dasar, dark/light mode, Bahasa Indonesia |
| **v0.2**       | Adaptasi rencana otomatis, pustaka strength & mobility dengan ilustrasi gerak manusia & timer latihan, reminder push & popup aktivitas baru dari jam tangan, ringkasan coach berbahasa manusia awam (LLM)                                                                                                                                              |
| **v0.3**       | Analitik progres lengkap (kebugaran/kelelahan/kesiapan, rasio beban mingguan, efisiensi detak jantung vs pace, prediksi lomba, VO2max), mode analitik tanpa rencana dari riwayat jam 180 hari, kalibrasi pace Easy dari HR aktual, koreksi cuaca panas/lembap, ekspor workout ke jam tangan via Intervals.icu                                          |
| **Later**      | Partner API langsung Garmin/Coros/Fitbit, app native Apple Health/Watch, percakapan interaktif penuh dengan coach                                                                                                                                                                                                                                      |

## 6. User stories utama

- Sebagai pelari, saya ingin memilih target (jarak, tanggal lomba, target waktu) agar rencana mundur dari hari lomba.
- Sebagai pelari, saya ingin menentukan hari yang bisa dipakai dan durasi maksimum agar jadwal cocok dengan pekerjaan saya.
- Sebagai pelari, saya ingin melihat sesi hari ini beserta tujuan, struktur (warm-up, main set, cool-down), dan pace target.
- Sebagai pelari, saya ingin memindahkan atau melewati sesi dan rencana menyesuaikan sisa minggu.
- Sebagai pelari, saya ingin aktivitas dari Strava otomatis dicocokkan dengan sesi terencana.
- Sebagai pelari, saya ingin ada sesi kekuatan dan mobilitas yang menyatu dengan jadwal lari.
- Sebagai pelari, saya ingin dapat menginstal aplikasi ke layar utama dan membuka rencana tanpa internet.

## 7. Kebutuhan fungsional

### 7.1 Autentikasi & profil

- FR-1: Login email magic link / Google. Data pengguna terisolasi (row-level security).
- FR-2: Profil: nama, tanggal lahir (opsional), tinggi/berat (opsional), satuan (km/mi), zona waktu, bahasa, serta batas minimal jarak lari & long run opsional per akun (`min_run_distance_m`, `min_long_run_distance_m`).

### 7.2 Onboarding

- FR-3: Wizard bertahap 5 langkah: (1) target, (2) level saat ini, (3) jadwal, (4) ritme & zona detak jantung (mode Detak Jantung atau Pace, plus sinkronisasi/edit Z2–Z5 sesuai jam tangan), (5) ringkasan & konfirmasi.
- FR-4: Input target: jarak (5K, 10K, 21K, 42K, custom), tanggal lomba (opsional), target waktu (opsional).
- FR-5: Input level: volume lari 4 minggu terakhir (km/minggu), frekuensi, lari terpanjang terakhir, hasil lomba/tes terbaru (untuk menghitung pace zone), atau pengambilan otomatis dari riwayat jam tangan yang tersinkron.
- FR-6: Input jadwal: hari tersedia, hari long run yang diinginkan, durasi maksimum per hari, hari yang wajib libur.
- FR-7: Preferensi: jumlah hari lari per minggu, sertakan strength (ya/tidak), sertakan mobility/yoga/pilates (ya/tidak), toleransi risiko (konservatif/normal/agresif), dan target zona detak jantung jam tangan.
- FR-8: Screening kesiapan sederhana (PAR-Q ringkas) dengan disclaimer non-medis; jawaban berisiko memunculkan saran konsultasi ke tenaga kesehatan sebelum melanjutkan.

### 7.3 Generator rencana

- FR-9: Menghasilkan rencana berperiode (base → build → peak → taper) mundur dari tanggal lomba, atau rencana N minggu jika tanpa tanggal; tetap menyertakan sesi kecepatan/kualitas terstruktur (tempo, interval VO2max, hill/strides) secara aman bahkan saat panduan utama berbasis detak jantung, serta menghormati batas minimal jarak lari/long run per akun jika diatur.
- FR-10: Tipe sesi: easy, long run, tempo, interval, hill/strides, recovery, race, cross-training, strength, mobility, rest.
- FR-11: Setiap sesi memiliki: tujuan, durasi/jarak, struktur langkah, target detak jantung (Z2–Z5)/pace terkalibrasi/RPE, dan alasan singkat ("mengapa sesi ini").
- FR-12: Aturan keselamatan wajib (lihat `TRAINING_LOGIC.md`): 12 aturan termasuk batas kenaikan volume mingguan, batas lonjakan jarak sesi tunggal (≤ 10% vs lari terpanjang 30 hari terakhir), minggu pemulihan, minimal 1 hari libur, tidak ada dua sesi keras berturut-turut, dan koreksi cuaca panas/lembap (mode RPE tropis).
- FR-13: Rencana dapat divalidasi oleh fungsi deterministik; jika melanggar aturan, generator gagal dan memperbaiki, bukan mengirim ke pengguna.

### 7.4 Kalender, sesi & progres

- FR-14: Tampilan minggu (agenda lengkap 7 hari termasuk hari istirahat) dan bulan di `/plan`; badge status (terjadwal, selesai, terlewat, dipindah).
- FR-15: Detail sesi dengan langkah terstruktur dan kalibrasi zona detak jantung/pace, dapat dibuka offline.
- FR-16: Pindah/lewati/tukar sesi; sistem menghitung ulang dampak pada minggu berjalan.
- FR-17: Log manual sesi (jarak, durasi, RPE, catatan, perasaan).
- FR-17b: Halaman `/progress` menampilkan analitik langsung dari riwayat jam tangan (kebugaran, kelelahan, kesiapan lomba, tren efisiensi detak jantung vs pace, zona detak jantung 180 hari) berbahasa Indonesia sehari-hari tanpa singkatan teknis yang membingungkan, dan tetap aktif meski pengguna belum membuat rencana latihan.

### 7.5 Adaptasi

- FR-18: Setelah tiap sesi/minggu, bandingkan rencana vs aktual (volume, pace, RPE) dan sesuaikan minggu berikutnya (naik, tahan, atau turun).
- FR-19: Deteksi sinyal risiko (lonjakan volume, RPE tinggi berturut-turut, sesi terlewat banyak) dan sarankan penyesuaian.
- FR-20: Setiap penyesuaian otomatis ditampilkan ke pengguna dengan alasan dan opsi membatalkan.

### 7.6 Integrasi & notifikasi aktivitas

- FR-21: Integrasi otomatis smartwatch gratis via **Intervals.icu** (Garmin Connect, COROS, Polar, Suunto, Wahoo, Amazfit, Huawei) dengan backfill riwayat 180 hari, pengambilan zona detak jantung aktual jam tangan (Z1–Z5, HR maks, HR istirahat, LTHR), sinkronisasi latar belakang + push notifikasi saat lari baru masuk, serta ekspor workout ke jam tangan.
- FR-22: Impor langsung file `.fit` / `.gpx` / `.tcx` sebagai jalur kelas satu untuk semua smartwatch dengan ekstraksi jarak, durasi, HR, cadence, dan elevasi; serta Strava OAuth opsional dengan _Compliance Firewall_ (data Strava dilarang dikirim ke LLM dan hanya ditampilkan ke pemilik akun).
- FR-23: (Later) Sambungan langsung API partner Garmin, COROS, Fitbit; Apple Watch/Apple Health lewat aplikasi native.

### 7.7 Strength & mobility

- FR-24: Pustaka latihan (nama, otot target, level, alat, durasi, instruksi, ilustrasi figur manusia/gerakan jelas + gambar studio, catatan keselamatan) tanpa gaya stickman dan tanpa emoticon.
- FR-25: Sesi strength 1–2x/minggu berfokus pada lari (single-leg, glute, core, calf); mobility/yoga/pilates 10–30 menit.
- FR-26: Sesi strength/mobility dipasangkan ke hari **Easy Run** yang aman (tidak bertabrakan dengan sesi keras atau H-1 sebelum sesi keras/long run) agar hari libur tetap menjadi pemulihan penuh.

### 7.8 Coach & saran harian

- FR-27: Kartu "Coach hari ini": ringkasan sesi, tips (hidrasi, warm-up, cuaca), dan bila perlu peringatan.
- FR-28: Penjelasan bahasa natural dihasilkan LLM dari data terstruktur; LLM tidak boleh mengubah angka beban tanpa melalui validator (lihat `ARCHITECTURE.md`).

### 7.9 PWA

- FR-29: Web app manifest, ikon maskable, splash, `display: standalone`, tema warna.
- FR-30: Service worker: precache app shell, cache rencana 14 hari ke depan, antrean sinkron untuk log offline.
- FR-31: Web Push (v0.2) untuk pengingat sesi; prompt izin muncul setelah nilai terlihat, bukan di awal.

## 8. Kebutuhan non-fungsional

- **Performa:** LCP < 2,5 dtk di 4G; JS awal < 200 KB gz untuk halaman utama.
- **Aksesibilitas:** WCAG 2.2 AA; kontras, fokus terlihat, target sentuh ≥ 44px, dukung reduced motion.
- **Privasi:** data kesehatan dan lokasi bersifat sensitif; enkripsi in transit/at rest; ekspor dan hapus data atas permintaan; patuhi UU PDP Indonesia.
- **Keamanan:** token integrasi disimpan terenkripsi di sisi server; tidak ada secret di klien; RLS di database.
- **Lokalisasi & Bahasa:** Bahasa Indonesia default (ramah pelari awam, bebas singkatan membingungkan, bebas emoticon — gunakan ikon Lucide); format tanggal/angka lokal; satuan km default; single font family **Plus Jakarta Sans**.
- **Keandalan:** sync idempoten, aman diulang; kegagalan integrasi tidak merusak rencana.

## 9. Metrik keberhasilan

- Aktivasi: % pengguna yang menyelesaikan onboarding dan mendapat rencana.
- Konsistensi: % sesi terencana yang diselesaikan per minggu (target ≥ 70%).
- Retensi: pengguna aktif minggu ke-4.
- Keselamatan: proporsi rencana yang lolos validator tanpa perbaikan manual (target 100% setelah perbaikan otomatis).
- Untuk fase pribadi: apakah rencana benar-benar dipakai dan dicapai sampai hari lomba.

## 10. Risiko & pertanyaan terbuka

| #   | Risiko / pertanyaan                                                                                                                                               | Mitigasi / tindakan                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | API Garmin, Coros butuh persetujuan partner; Apple Health tidak bisa diakses dari web                                                                             | Mulai dari Strava + impor file; native/partner di fase akhir                                                                                                                                                                                           |
| R2  | Strava API Agreement (Nov 2024–2026) melarang penggunaan data Strava di model AI/LLM (termasuk _inference-only_/RAG) dan membatasi tampilan hanya ke pemilik data | Terapkan _Compliance Firewall_: data `provider = 'strava'` hanya diolah oleh mesin deterministik (`/lib/training`) & UI pemilik; payload LLM hanya menerima sesi rencana Cadenza + RPE/feeling manual; jadikan impor `.fit/.gpx/.tcx` jalur kelas satu |
| R3  | LLM salah memberi saran latihan                                                                                                                                   | LLM hanya menjelaskan dan menyarankan; angka beban dibuat mesin aturan + validator                                                                                                                                                                     |
| R4  | Cedera pengguna                                                                                                                                                   | Disclaimer, PAR-Q, aturan konservatif, rekomendasi ke tenaga medis                                                                                                                                                                                     |
| R5  | Fitbit Web API sedang bertransisi                                                                                                                                 | Verifikasi status API terbaru saat masuk fase integrasi                                                                                                                                                                                                |
| Q1  | Nama produk: Cadenza (dipilih). Ketersediaan domain, app store, sosmed, dan merek dagang sudah dicek?                                                             | Cek sebelum branding final                                                                                                                                                                                                                             |
| Q2  | Apakah akan dipublikasikan atau untuk pribadi?                                                                                                                    | Menentukan kebutuhan legal, billing, dan skala                                                                                                                                                                                                         |
| Q3  | Penyedia LLM (Gemini / Claude) dan anggaran biaya?                                                                                                                | Tentukan sebelum fase v0.2                                                                                                                                                                                                                             |

---

name: Neo-Pop Athletic
colors:
surface: '#13131a'
surface-dim: '#13131a'
surface-bright: '#393841'
surface-container-lowest: '#0e0e15'
surface-container-low: '#1b1b22'
surface-container: '#1f1f26'
surface-container-high: '#2a2931'
surface-container-highest: '#34343c'
on-surface: '#e4e1ec'
on-surface-variant: '#c3c9ae'
inverse-surface: '#e4e1ec'
inverse-on-surface: '#303038'
outline: '#8d937b'
outline-variant: '#434934'
surface-tint: '#a2d801'
primary: '#ffffff'
on-primary: '#263500'
primary-container: '#bdf532'
on-primary-container: '#516e00'
inverse-primary: '#4c6700'
secondary: '#cabeff'
on-secondary: '#30009a'
secondary-container: '#4716cb'
on-secondary-container: '#b8aaff'
tertiary: '#ffffff'
on-tertiary: '#64003a'
tertiary-container: '#ffd9e5'
on-tertiary-container: '#ba2174'
error: '#ffb4ab'
on-error: '#690005'
error-container: '#93000a'
on-error-container: '#ffdad6'
primary-fixed: '#bdf532'
primary-fixed-dim: '#a2d801'
on-primary-fixed: '#141f00'
on-primary-fixed-variant: '#384e00'
secondary-fixed: '#e6deff'
secondary-fixed-dim: '#cabeff'
on-secondary-fixed: '#1c0062'
on-secondary-fixed-variant: '#4716cb'
tertiary-fixed: '#ffd9e5'
tertiary-fixed-dim: '#ffb0ce'
on-tertiary-fixed: '#3e0022'
on-tertiary-fixed-variant: '#8c0053'
background: '#13131a'
on-background: '#e4e1ec'
surface-variant: '#34343c'
volt: '#C6FF3D'
hyper-violet: '#7B5CFF'
bubblegum: '#FF5CAA'
aqua-pop: '#2DE2E6'
tangerine: '#FF8A3D'
midnight: '#0B0B12'
surface-dark: '#14141F'
surface-dark-2: '#1D1D2B'
border-dark: '#2E2E42'
lavender-mist: '#F7F3FF'
ink: '#14102B'
typography:
display-hero:
fontFamily: Plus Jakarta Sans
fontSize: 48px
fontWeight: '800'
lineHeight: 52px
letterSpacing: -0.03em
display-hero-mobile:
fontFamily: Plus Jakarta Sans
fontSize: 36px
fontWeight: '800'
lineHeight: 40px
letterSpacing: -0.02em
headline-lg:
fontFamily: Plus Jakarta Sans
fontSize: 32px
fontWeight: '700'
lineHeight: 38px
letterSpacing: -0.02em
headline-md:
fontFamily: Plus Jakarta Sans
fontSize: 24px
fontWeight: '700'
lineHeight: 30px
letterSpacing: -0.01em
headline-sm:
fontFamily: Plus Jakarta Sans
fontSize: 20px
fontWeight: '600'
lineHeight: 26px
title-md:
fontFamily: Plus Jakarta Sans
fontSize: 16px
fontWeight: '600'
lineHeight: 22px
body-lg:
fontFamily: Plus Jakarta Sans
fontSize: 16px
fontWeight: '400'
lineHeight: 24px
body-md:
fontFamily: Plus Jakarta Sans
fontSize: 14px
fontWeight: '400'
lineHeight: 20px
body-sm:
fontFamily: Plus Jakarta Sans
fontSize: 12px
fontWeight: '400'
lineHeight: 16px
metric-lg:
fontFamily: JetBrains Mono
fontSize: 40px
fontWeight: '700'
lineHeight: 44px
letterSpacing: -0.04em
metric-md:
fontFamily: JetBrains Mono
fontSize: 24px
fontWeight: '700'
lineHeight: 28px
letterSpacing: -0.02em
label-md:
fontFamily: JetBrains Mono
fontSize: 12px
fontWeight: '500'
lineHeight: 16px
letterSpacing: 0.04em
label-sm:
fontFamily: JetBrains Mono
fontSize: 10px
fontWeight: '600'
lineHeight: 12px
letterSpacing: 0.06em
rounded:
sm: 0.5rem
DEFAULT: 1rem
md: 1.5rem
lg: 2rem
xl: 3rem
full: 9999px
spacing:
gutter: 1rem
gutter-sm: 0.75rem
margin: 1.25rem
margin-lg: 2rem
space-xs: 0.25rem
space-sm: 0.5rem
space-md: 1rem
space-lg: 1.5rem
space-xl: 2rem
---

# design.md — Design System Pace (Edisi Gen Z)

> Versi 0.2. Menggantikan versi 0.1 (palet krem-oranye yang lebih tenang). Arah baru: **neo-pop athletic** — berani, playful, energik, tapi tetap terbaca dan aman dipakai.
>
> Agent: token di bawah adalah satu-satunya sumber gaya. Jangan menambah warna, font, atau radius baru tanpa memperbarui file ini.

## 1. Arah visual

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

### 2.2 Token CSS

```css
:root {
  --bg: #f7f3ff;
  --surface: #ffffff;
  --surface-2: #eee8ff;
  --border: #14102b;
  --text: #14102b;
  --text-muted: #5e5a78;
  --primary: #c6ff3d;
  --on-primary: #14102b;
  --secondary: #6a45ff;
  --on-secondary: #ffffff;
  --highlight: #ff3d9a;
  --aqua: #00b8c4;
  --tangerine: #f06a1a;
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
}
```

### 2.4 Tipografi

- Display: Unbounded (600–800)
- Body / UI: Plus Jakarta Sans (400–700)
- Data: JetBrains Mono (500–700)

### 2.5 Bentuk

- Radius: sm 10 · md 16 · lg 24 · xl 32 · full 999.
- Bento card lg-xl, Button full.
- Mobile-first, dark-first.
