# TRAINING_LOGIC.md — Domain Pelatihan Lari

> Dokumen ini mendefinisikan aturan yang diterapkan oleh mesin latihan (`/lib/training`). Angka di sini adalah titik awal yang konservatif; harus ditinjau (idealnya oleh pelatih lari berlisensi) sebelum dipakai publik. Aplikasi bukan alat medis.

## 1. Input mesin

```ts
type PlanInput = {
  goal: { distanceM: number; raceDate?: string; targetTimeS?: number };
  fitness: {
    weeklyKm4w: number;
    longestRunM: number;
    recentRace?: { distanceM: number; timeS: number };
  };
  availability: {
    daysAvailable: number[];
    longRunDay: number;
    maxMinutesByDay: Record<number, number>;
    runsPerWeek: number;
  };
  prefs: {
    riskTolerance: "conservative" | "normal" | "aggressive";
    strength: boolean;
    mobility: boolean;
  };
  startDate: string; // ISO
};
```

## 2. Klasifikasi level

| Level    | Ciri                                                                                    | Pendekatan                                                                       |
| -------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Pemula   | < 15 km/minggu tanpa pengalaman rutin (< 12 bln) & tanpa riwayat lari jauh ≥ 15 km      | Run/walk → lari kontinu, 3 hari lari, tanpa interval berat di 4–6 minggu pertama |
| Menengah | 15–40 km/minggu, atau pelari berpengalaman (≥ 12 bln / riwayat ≥ 15 km) yang mulai lagi | 3–5 hari lari, volume awal tetap konservatif mengikuti `weeklyKm4w` saat ini     |
| Lanjut   | > 40 km/minggu                                                                          | 4–6 hari lari, 2 sesi kualitas + long run                                        |

Level menentukan volume awal, volume puncak, dan jenis sesi yang boleh dipakai.

## 3. Periodisasi

Mundur dari `raceDate`. Contoh pembagian (dapat disesuaikan panjang total):

| Fase  | Porsi                                            | Fokus & Distribusi Intensitas (TID)                                                                                     |
| ----- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Base  | ~35–40%                                          | Volume aerobik, long run bertahap, strides, fondasi strength — pola **Pyramidal** (~80% Easy Z1, ~15% Z2, ≤5% Z3)       |
| Build | ~35–40%                                          | Tempo/Threshold, interval, long run progresif — pola **Pyramidal** (tetap ≥75–80% volume Easy)                          |
| Peak  | ~15%                                             | Spesifik lomba, volume puncak — 5K/10K bergeser ke **Polarized** (~80% Z1, ~5–8% Z2, ~12–15% Z3); HM/FM tetap Pyramidal |
| Taper | 1–3 minggu (5K/10K: 1–1,5; HM: 2; Marathon: 2–3) | Penurunan volume **eksponensial 41–60%** (Mujika & Padilla), intensitas & frekuensi (maks turun 20%) dipertahankan      |

Panjang rencana minimum: 5K = 6 minggu, 10K = 8 minggu, HM = 10 minggu, Marathon = 14 minggu (pemula: 16–20). Jika waktu ke lomba lebih pendek, beri peringatan dan buat rencana "aman" (bukan menjejalkan beban).

Tanpa `raceDate`: buat blok 8–12 minggu dengan tujuan peningkatan kebugaran atau uji coba di akhir.

## 4. Progres volume

- Volume awal = min(rata-rata 4 minggu terakhir, batas level) — jangan mulai di atas kapasitas saat ini.
- Kenaikan mingguan maksimum: **konservatif 5–7%, normal 8–10%, agresif ≤ 12%** dari minggu sebelumnya. (Untuk volume rendah < 20 km, kenaikan absolut ≤ 3 km/minggu.)
- **Minggu pemulihan (cutback)** setiap 3–4 minggu: volume turun 20–30%.
- **Single-Session Distance Spike (Frandsen & Nielsen, _BJSM_ 2025):** Tidak ada satu sesi lari pun yang jaraknya melampaui **110% dari lari terpanjang dalam 30 hari terakhir** (lonjakan > 10% pada satu sesi terbukti meningkatkan risiko cedera _overuse_ sebesar +64% pada kohort 5.205 pelari). Untuk pemula bervolume sangat rendah (< 4 km), gunakan progres berbasis durasi run/walk.
- Long run ≤ 30–35% volume mingguan dan ≤ batas durasi (mis. 2,5 jam untuk non-marathon; maks 3–3,5 jam untuk marathon pelari rekreasional).
- Long run terpanjang: 5K ≈ 8–10 km, 10K ≈ 12–16 km, HM ≈ 18–21 km, Marathon ≈ 28–32 km.
- Sesi kualitas (tempo/interval): total ≤ 20–25% volume mingguan; ≤ 10–15% waktu di intensitas tinggi (≥ 75–80% total volume di zona Easy).

## 5. Distribusi sesi mingguan (contoh)

| Lari/minggu | Susunan                                              |
| ----------- | ---------------------------------------------------- |
| 3           | Easy · Kualitas · Long run                           |
| 4           | Easy · Kualitas · Easy · Long run                    |
| 5           | Easy · Kualitas · Easy · Kualitas/Strides · Long run |
| 6           | Tambah easy/recovery pendek                          |

Strength 1–2x/minggu (di hari lari easy, atau hari terpisah) dan mobility 1–3x/minggu (10–30 mnt) mengisi hari tersisa.

## 6. Zona latihan

### 6.1 Sumber pace

1. Bila ada hasil lomba/tes terbaru (3–12 minggu): hitung **VDOT** (Daniels) → pace Easy, Marathon, Threshold, Interval, Repetition.
2. Bila tidak ada: estimasi dari target waktu (dengan batas kewajaran) atau dari tes 20–30 menit / 1 mil.
3. Bila tidak ada data sama sekali: gunakan **RPE** dan "talk test" sampai ada data (setelah 2–3 minggu, kalibrasi dari aktivitas Strava).

Prediksi lomba:

- **≤ Half Marathon (5K/10K/HM):** Gunakan Riegel `T2 = T1 × (D2/D1)^1.06` (tampilkan sebagai rentang ±2–3%, bukan angka tunggal).
- **Full Marathon (42,2K):** Karena Riegel `1.06` dan tabel VDOT standar cenderung terlalu optimistis 10–20+ menit untuk pelari rekreasional (Vickers & Vertosick, 2016), terapkan **koreksi volume mingguan** (eksponen konservatif `1.08–1.12` saat rata-rata volume < 50 km/minggu) dan tampilkan rentang realistis.

### 6.2 Zona (ringkas)

| Zona               | Tujuan          | RPE         | Kira-kira                          |
| ------------------ | --------------- | ----------- | ---------------------------------- |
| Easy/Recovery      | Fondasi aerobik | 2–4         | Bisa ngobrol penuh kalimat         |
| Steady/Marathon    | Ketahanan       | 5–6         | Nyaman-tegas                       |
| Tempo/Threshold    | Ambang laktat   | 7           | "Nyaman-keras", kalimat pendek     |
| Interval           | VO₂max          | 8–9         | Sulit, kalimat 1–2 kata            |
| Repetition/Strides | Ekonomi lari    | 8 (singkat) | Cepat, terkontrol, pemulihan penuh |

Zona detak jantung hanya opsional (butuh HRmax/HR ambang yang valid); default memakai pace + RPE.

### 6.3 Koreksi iklim tropis (panas & lembap — inti untuk pelari Indonesia)

Panas dan kelembapan tinggi (iklim tropis Indonesia: umumnya suhu 26–32°C, _dew point_ 22–26°C) menghambat penguapan keringat dan memicu _cardiac drift_. Gunakan metrik praktis `Temp (°F) + Dew Point (°F)`:

| `Temp(°F) + DewPoint(°F)` | Perlambatan pace disarankan | Panduan eksekusi                                                  |
| ------------------------- | --------------------------- | ----------------------------------------------------------------- |
| ≤ 120                     | 0–2%                        | Ikuti target pace normal                                          |
| 121–140                   | 2–5%                        | Longgarkan pace Easy & Tempo                                      |
| 141–150                   | 5–7%                        | Prioritaskan RPE/HR daripada pace                                 |
| 151–160                   | 7–9,5%                      | Pecah Tempo kontinu jadi _cruise intervals_                       |
| ≥ 161                     | 10–15%+                     | Peringatan panas; sarankan lari pagi/malam, hidrasi, dan mode RPE |

Pelari yang sudah teraklimatisasi panas (2–3 minggu) memakai batas bawah tabel; paparan matahari langsung (WBGT tinggi) memakai batas atas. Sediakan toggle "Mode Cuaca Panas (utamakan RPE)" di detail sesi.

## 7. Template sesi (contoh)

- **Easy run:** 10 mnt jalan/jog → easy 30–60 mnt → 4–6 strides opsional.
- **Tempo, Cruise Intervals & Tempo Progresif:** 15 mnt warm-up · pilihan rotasi: `2–3×(800m–1.8km)` _Cruise Intervals_ (jeda 90 dtk, optimal saat panas lembap), _Tempo Progresif_ (paruh stabil → ambang laktat), _Repetisi Pace Lomba_, atau tempo kontinu · 10 mnt cool-down.
- **Interval, Fartlek & Interval Piramida:** 15 mnt warm-up · rotasi multi-minggu: _Fartlek_ ritmis bertingkat (`300m–900m`, jeda 90 dtk), _Interval Piramida_ (`400–800–1200–800–400m`), atau `400m/800m/1000m/1600m` `@ interval` spesifik jarak lomba (jeda 2 mnt) · 10 mnt cool-down.
- **Tanjakan Berulang (Hill Repeats):** `3–8×300m` dorongan tanjakan kuat dengan jalan/jog turun pemulihan `90 dtk` untuk efisiensi tenaga dorong & kekuatan otot.
- **Long run & Long Run Progresif:** santai (`easy`); untuk pelari menengah/lanjut di fase Build/Peak (`≥ 10 km`), paruh akhir 20–25% masuk ke blok stabil / pace lomba (`marathon` zone, tetap `isHard: false`).
- **Back-to-Back Trail Long Run (Ultra ≥ 45 km):** Lari trail santai menengah (`isHard: false`, ≤ 72% Long Run) sehari sebelum Long Run Utama pada fase Build/Peak, sekaligus memperiodisasi target **Total Tanjakan Mingguan (`targetElevationM`)** dari Base hingga Taper.
- **Run/walk (pemula):** mis. minggu 1: 8×(1 mnt lari / 2 mnt jalan), naik bertahap hingga lari kontinu 20–30 mnt.
- **Hill/strides:** 6–8×20–30 dtk tanjakan, jalan turun pemulihan.
- **Strength & Plyometrics (30–40 mnt, 1–2×/minggu):** Terbukti meningkatkan _running economy_ 2–8% (Blagrove 2018; Llanos-Lagos 2024). Kombinasikan beban terkontrol/berat (squat/goblet, split squat, single-leg RDL, step-up, hip thrust, calf raise — efektif untuk kecepatan tinggi) dengan pliometrik ringan sesuai level (pogo hops, skipping, single-leg hops — efektif untuk efisiensi langkah pada kecepatan rendah–sedang) + core (plank/dead bug/side plank). 2–3 set × 6–12 reps, progres bertahap.
- **Mobility/yoga/pilates (10–30 mnt):** hip flexor, hamstring, calf, thoracic, core pilates, stabilitas panggul.

## 8. Aturan keselamatan (validator wajib)

`validatePlan()` menolak rencana yang melanggar salah satu:

1. Kenaikan volume mingguan melebihi batas tingkat risiko.
2. Tidak ada minggu cutback dalam 4 minggu berturut-turut.
3. Tidak ada minimal 1 hari libur penuh per minggu (bukan lari).
4. Dua sesi intensitas tinggi (tempo/interval/long run keras) berurutan tanpa hari easy/istirahat di antaranya.
5. Long run > batas persentase volume atau batas durasi.
6. Sesi kualitas > batas persen volume mingguan.
7. Pemula mendapat interval berat sebelum minggu ke-5 atau tanpa fondasi.
8. Lari di hari yang tidak tersedia, atau durasi melebihi `maxMinutesByDay`.
9. Sesi strength berat di H-1 sebelum sesi kualitas/long run, atau di hari yang sama dengan sesi keras (kecuali gerakan ringan).
10. Taper kurang dari minimum, penurunan volume taper tidak progresif, atau volume minggu lomba > minggu sebelumnya.
11. Pace target di luar rentang kewajaran fisiologis untuk pengguna (mis. > 10% lebih cepat dari estimasi saat ini tanpa progres).
12. **Lonjakan jarak sesi tunggal (Single-Session Spike):** Jarak satu sesi lari melebihi **110%** dari lari terpanjang dalam 30 hari terakhir (kecuali pemula pada fase run/walk dengan jarak < 4 km yang memakai progres durasi).

Validator mengembalikan daftar pelanggaran; generator memperbaiki otomatis (turunkan volume, geser sesi) dan menjalankan ulang. Semua aturan dicakup unit test.

## 9. Aturan adaptasi

Evaluasi mingguan (dan setelah tiap sesi) memakai: kepatuhan (% jarak/durasi terlaksana), **sRPE** (`durasi menit × RPE`), **TRIMP** (jika data HR jam tangan tersedia), **Aerobic Decoupling / Cardiac Drift (`Pa:Hr`)** pada lari steady ≥ 45 mnt (`< 5%` = fondasi baik; `> 8–10%` = sinyal kelelahan/dehidrasi/kurang base), deteksi lonjakan sesi tunggal (> 10% vs 30 hari terakhir), tren pace di zona easy, dan kesan pengguna (feeling).

| Kondisi                                                                    | Tindakan                                                                       |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Kepatuhan ≥ 90% & efisiensi Easy naik ≥ 5% (RPE ≤ 4, Z2 stabil)            | Naikkan target pace bertahap (`+1,2` Skor Kebugaran Lari, jaga HR zona kustom) |
| Kepatuhan ≥ 90% & RPE sesuai/lebih rendah                                  | Lanjut sesuai rencana (atau naik minor bila konservatif tidak dipilih)         |
| Kepatuhan 70–90%                                                           | Pertahankan volume minggu berikutnya; jangan "mengejar" sesi terlewat          |
| Kepatuhan < 70% atau 1 minggu tidak ada aktivitas                          | Turunkan 10–20% dan ulangi minggu; jika ≥ 2 minggu absen: mulai ulang bertahap |
| Sinyal pemulihan pagi menurun (Tidur < 5,5 jam / RHR +6 / HRV turun ≥ 15%) | Ganti 1 sesi keras berikutnya menjadi Lari Santai secara aman                  |
| RPE lebih tinggi dari harapan 2+ sesi berturut-turut                       | Ganti 1 sesi keras jadi easy, tinjau tidur/stres, sarankan istirahat           |
| Pengguna melaporkan nyeri (bukan pegal biasa)                              | Hentikan sesi keras, sarankan istirahat dan konsultasi ke tenaga kesehatan     |
| Sesi terlewat                                                              | Jangan digandakan ke hari lain; sesi long run boleh digeser ≤ 2 hari bila aman |
| Hasil lomba/tes baru                                                       | Hitung ulang zona pace                                                         |

Setiap adaptasi disimpan di `adaptations` dengan alasan dan dapat diurungkan.

## 10. Disclaimer & batas

- Tampilkan pernyataan bahwa aplikasi bersifat panduan kebugaran umum dan bukan nasihat medis.
- Screening PAR-Q ringkas saat onboarding; jawaban "ya" pada pertanyaan kardiovaskular/nyeri dada/pingsan → sarankan konsultasi dokter sebelum melanjutkan.
- Jangan pernah memberi diagnosis, dosis obat, atau rencana penurunan berat badan ekstrem.
- Pengguna di bawah 18 tahun: tampilkan panduan khusus atau batasi fitur (belum didukung di MVP).

---

## 11. Periodisasi Multi-Race & Aturan Keselamatan (`FR-48` & `FR-48b`)

- **Lomba Utama:** Sasaran utama di akhir blok dengan fase penuh (`Base → Build → Peak → Taper`). Pemulihan pasca-lomba `7–14 hari` (`FR-20c`) dan CTA _"Mulai Blok Baru"_ di Laporan Lomba (`FR-43`) berlaku **hanya** untuk Lomba Utama.
- **Lomba Uji Coba (`tune_up`):**
  - Jarak wajib **`<` jarak Lomba Utama**.
  - Wajib berjarak minimal **`14 hari`** sebelum Lomba Utama (atau minimal **`21 hari`** bila jarak lomba uji coba **`≥ 21 km`**), dan minimal **`7 hari`** dari lomba sisipan lain (karena `FR-48` membersihkan hari keras `3 hari` sebelum + `4 hari` sesudah tiap lomba sehingga pemulihan tidak tumpang tindih). Maksimal `3` lomba sisipan per rencana.
  - Minggu pelaksanaan mendapat **Pengurangan Beban Singkat ~20%** untuk menjaga kesegaran kaki tanpa memicu drop baseline pada `RULE_01`.
  - Tidak ada sesi kualitas keras dalam `3 hari` sebelum lomba maupun `4 hari` setelah lomba (`RULE_04` & `RULE_09`).
  - Menggantikan slot `Long Run` akhir pekan dengan sesi `race` (`isHard: true`, dikecualikan dari `RULE_07` dan `RULE_08`).
- **Lomba Santai (`fun_run`):**
  - Jarak wajib `<` jarak Lomba Utama dengan batas jarak antar lomba yang sama (`≥ 14/21 hari` dari Lomba Utama, `≥ 7 hari` dari lomba sisipan lain); tanpa pengurangan volume khusus; menggantikan slot akhir pekan dengan sesi `race` berintensitas terkontrol (`isHard: false`, Skala Usaha `4`).

## 12. Metodologi Road vs Trail & Keselamatan Ultra (`FR-49` & `FR-49b`)

- **Road (`surface = 'road'`):** Fokus pada konsistensi pace target, ambang laktat (`Tempo`), dan kapasitas aerobik (`Interval`) sesuai jarak lomba.
- **Trail (`surface = 'trail'`):**
  - Memprioritaskan **Lari Berbasis Waktu** serta kontrol detak jantung/Skala Usaha. Pada seluruh sesi medan Trail, **target pace tidak ditampilkan/disetel (`null`)** karena pace di jalur menanjak/turunan tidak bermakna.
  - Sesi Lari Panjang diberi label **"Lari Panjang Trail (Berbasis Waktu)"** dan tetap tunduk pada seluruh 12 aturan keselamatan (`≤ 10%` lonjakan mingguan, `≤ 35%` porsi Lari Panjang).
  - Di fase `Build` dan `Peak`, sesi kualitas memprioritaskan `hill_strides` (latihan tanjakan terkontrol) dan latihan kekuatan eksentrik stabilitas turunan (`Latihan Kekuatan & Stabilitas Trail`).
  - **Prediksi Lomba & Skor Kebugaran Lari (`FR-40`):** Tidak dihitung untuk target `Trail` maupun jarak `> 42,195 m` karena rumus Riegel/VDOT dikalibrasi untuk lari jalan raya datar.
- **Pemeriksaan Kelayakan (`checkPlanFeasibility`):**
  - Sebelum menyimpan atau membuat pratinjau rencana, hitung proyeksi puncak volume mingguan dan Lari Panjang aman yang realistis dicapai dalam `totalWeeks` sesuai `weeklyKm4w`, `longestRunM`, dan `riskTolerance`.
  - Jika jarak target `≥ 35 km` (Maraton/Ultra) atau `surface === 'trail'` dengan jarak `≥ 25 km`, namun waktu/volume awal terlalu singkat sehingga rasio kesiapan puncak masih jauh di bawah kebutuhan jarak (mis. pemula `weeklyKm4w = 15 km` menarget `100 km` dalam `12 minggu`), rencana dianggap **tidak layak aman** dan ditolak sebelum tersimpan sambil menyarankan jarak lebih dekat atau tanggal lomba lebih jauh.

## 13. Perencana Hari Lomba, Nutrisi & Adaptasi Ketinggian (`FR-51` & `FR-52`)

_Sumber acuan klinis & nutrisi olahraga (ditinjau 10 Desember 2026):_

- **Hidrasi, Karbohidrat & Natrium:** _American College of Sports Medicine (ACSM) Position Stand: Exercise and Fluid Replacement_ (Sawka et al., _Med Sci Sports Exerc_, 2007) serta konsensus oksidasi karbohidrat multi-transporter olahraga ketahanan (_ISSN / Jeukendrup_).
- **Adaptasi Ketinggian:** _Wilderness Medical Society (WMS) Clinical Practice Guidelines for the Prevention and Treatment of Acute Altitude Illness_ (Luks et al., diperbarui).

Aturan deterministik:

- **Strategi Segmen Hari Lomba (`FR-51`):** Membagi lomba menjadi 3 fase (`0–30%`, `30–75%`, `75–100%`) dengan target Skala Usaha dan detak jantung. Khusus target **`Road ≤ 42 km`** yang memiliki `targetTimeS` atau `predictedExpectedS` (dari Prediksi Lomba), tampilkan acuan pace segmen dengan label **"target latihan, bukan jaminan waktu finis"**; tanpa keduanya (atau pada `Trail` / `> 42 km`), strategi hanya memakai Skala Usaha & detak jantung.
- **Nutrisi & Hidrasi (Semua dalam Rentang Konservatif, Tanpa Suplemen/Obat):**
  - `< 60 menit`: cairan **`350–550 ml/jam`**, karbohidrat **`0–20 gram/jam`**, natrium **`0–300 mg/jam`** (air mineral atau minuman ringan sesuai rasa haus).
  - `60–150 menit`: cairan **`400–650 ml/jam`** (cuaca panas/trail **`450–750 ml/jam`**), karbohidrat **`30–60 gram/jam`**, natrium **`300–600 mg/jam`**.
  - `> 150 menit` (Maraton/Trail/Ultra): cairan **`450–750 ml/jam`** (cuaca panas/trail **`500–800 ml/jam`**), karbohidrat **`60–90 gram/jam`**, natrium **`400–700 mg/jam`**.
  - **Peringatan Wajib Tetap:** Minum sesuai rasa haus dan **jangan berlebihan** (risiko **hiponatremia** — kadar garam darah terlalu rendah akibat minum berlebihan), patuhi aturan resmi penyelenggara, dan konsultasi tenaga kesehatan bila memiliki kondisi medis (jantung, ginjal, diabetes, tekanan darah) atau mengonsumsi obat rutin. Daftar karbohidrat **H-7 s.d. H-1** memakai rentang umum makanan familiar tanpa rekomendasi suplemen atau obat.
- **Perlengkapan Wajib & Adaptasi Ketinggian:**
  - Daftar perlengkapan Trail/Ultra (`hydration vest`, jaket tahan angin/hujan, lampu kepala + baterai cadangan, peluit, selimut termal, P3K ringkas) tetap merujuk daftar resmi panitia.
  - **Pemicu Adaptasi Ketinggian (`FR-52(d)`):** Ditentukan strictly oleh **Ketinggian Maksimum (`max_altitude_m ≥ 2.000 m`)** sesuai batas awal risiko WMS (`2.000–2.500 m`), **bukan** dari Total Tanjakan (`elevation_gain_m`). Jika `max_altitude_m >= 2.000 m`, wajib menampilkan tanda bahaya ketinggian (sakit kepala berat, mual/muntah, sesak napas saat istirahat, pusing berat, atau kebingungan) dengan instruksi **segera turun ke ketinggian lebih rendah dan cari bantuan medis**.
