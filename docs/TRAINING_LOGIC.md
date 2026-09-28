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

| Level    | Ciri                                   | Pendekatan                                                                       |
| -------- | -------------------------------------- | -------------------------------------------------------------------------------- |
| Pemula   | < 15 km/minggu atau belum pernah lomba | Run/walk → lari kontinu, 3 hari lari, tanpa interval berat di 4–6 minggu pertama |
| Menengah | 15–40 km/minggu                        | 3–5 hari lari, 1 sesi kualitas awalnya, lalu 2                                   |
| Lanjut   | > 40 km/minggu                         | 4–6 hari lari, 2 sesi kualitas + long run                                        |

Level menentukan volume awal, volume puncak, dan jenis sesi yang boleh dipakai.

## 3. Periodisasi

Mundur dari `raceDate`. Contoh pembagian (dapat disesuaikan panjang total):

| Fase  | Porsi                                            | Fokus                                                        |
| ----- | ------------------------------------------------ | ------------------------------------------------------------ |
| Base  | ~35–40%                                          | Volume aerobik, long run bertahap, strides, fondasi strength |
| Build | ~35–40%                                          | Tempo, interval, long run progresif                          |
| Peak  | ~15%                                             | Spesifik lomba, volume tertinggi                             |
| Taper | 1–3 minggu (5K/10K: 1–1,5; HM: 2; Marathon: 2–3) | Volume turun bertahap, intensitas dipertahankan, kesegaran   |

Panjang rencana minimum: 5K = 6 minggu, 10K = 8 minggu, HM = 10 minggu, Marathon = 14 minggu (pemula: 16–20). Jika waktu ke lomba lebih pendek, beri peringatan dan buat rencana "aman" (bukan menjejalkan beban).

Tanpa `raceDate`: buat blok 8–12 minggu dengan tujuan peningkatan kebugaran atau uji coba di akhir.

## 4. Progres volume

- Volume awal = min(rata-rata 4 minggu terakhir, batas level) — jangan mulai di atas kapasitas saat ini.
- Kenaikan mingguan maksimum: **konservatif 5–7%, normal 8–10%, agresif ≤ 12%** dari minggu sebelumnya. (Untuk volume rendah < 20 km, kenaikan absolut ≤ 3 km/minggu.)
- **Minggu pemulihan (cutback)** setiap 3–4 minggu: volume turun 20–30%.
- Long run ≤ 30–35% volume mingguan dan ≤ batas durasi (mis. 2,5 jam) kecuali marathon.
- Long run terpanjang: 5K ≈ 8–10 km, 10K ≈ 12–16 km, HM ≈ 18–21 km, Marathon ≈ 30–32 km.
- Sesi kualitas (tempo/interval): total ≤ 20–25% volume mingguan; ≤ 10% waktu di intensitas tinggi.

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

Prediksi lomba (cadangan): Riegel `T2 = T1 × (D2/D1)^1.06` (beri rentang, bukan angka tunggal).

### 6.2 Zona (ringkas)

| Zona               | Tujuan          | RPE         | Kira-kira                          |
| ------------------ | --------------- | ----------- | ---------------------------------- |
| Easy/Recovery      | Fondasi aerobik | 2–4         | Bisa ngobrol penuh kalimat         |
| Steady/Marathon    | Ketahanan       | 5–6         | Nyaman-tegas                       |
| Tempo/Threshold    | Ambang laktat   | 7           | "Nyaman-keras", kalimat pendek     |
| Interval           | VO₂max          | 8–9         | Sulit, kalimat 1–2 kata            |
| Repetition/Strides | Ekonomi lari    | 8 (singkat) | Cepat, terkontrol, pemulihan penuh |

Zona detak jantung hanya opsional (butuh HRmax/HR ambang yang valid); default memakai pace + RPE.

### 6.3 Koreksi lingkungan (fase v0.3)

Panas dan lembap (iklim tropis) memperlambat pace. Sediakan opsi koreksi pace berdasarkan suhu/kelembapan atau "lari berdasarkan RPE" saat cuaca panas. Sarankan lari pagi/sore, hidrasi, dan pelonggaran target di hari sangat panas.

## 7. Template sesi (contoh)

- **Easy run:** 10 mnt jalan/jog → easy 30–60 mnt → 4–6 strides opsional.
- **Tempo:** 15 mnt warm-up · 2×10 mnt @ tempo (jeda 2 mnt jog) atau 20–30 mnt kontinu · 10 mnt cool-down.
- **Interval:** 15 mnt warm-up · 6×3 mnt @ interval (jeda 2 mnt jog) · 10 mnt cool-down.
- **Long run:** easy; opsional akhir progresif atau blok marathon-pace untuk level menengah/lanjut.
- **Run/walk (pemula):** mis. minggu 1: 8×(1 mnt lari / 2 mnt jalan), naik bertahap hingga lari kontinu 20–30 mnt.
- **Hill/strides:** 6–8×20–30 dtk tanjakan, jalan turun pemulihan.
- **Strength (30–40 mnt):** squat/goblet, lunge/split squat, single-leg RDL, step-up, hip thrust/glute bridge, calf raise, plank/dead bug/side plank. 2–3 set × 6–12 reps, progres bertahap.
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
10. Taper kurang dari minimum, atau volume minggu lomba > minggu sebelumnya.
11. Pace target di luar rentang kewajaran fisiologis untuk pengguna (mis. > 10% lebih cepat dari estimasi saat ini tanpa progres).

Validator mengembalikan daftar pelanggaran; generator memperbaiki otomatis (turunkan volume, geser sesi) dan menjalankan ulang. Semua aturan dicakup unit test.

## 9. Aturan adaptasi

Evaluasi mingguan (dan setelah tiap sesi) memakai: kepatuhan (% jarak/durasi terlaksana), RPE vs yang diharapkan, tren pace di zona easy, dan kesan pengguna (feeling).

| Kondisi                                              | Tindakan                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| Kepatuhan ≥ 90% & RPE sesuai/lebih rendah            | Lanjut sesuai rencana (atau naik minor bila konservatif tidak dipilih)         |
| Kepatuhan 70–90%                                     | Pertahankan volume minggu berikutnya; jangan "mengejar" sesi terlewat          |
| Kepatuhan < 70% atau 1 minggu tidak ada aktivitas    | Turunkan 10–20% dan ulangi minggu; jika ≥ 2 minggu absen: mulai ulang bertahap |
| RPE lebih tinggi dari harapan 2+ sesi berturut-turut | Ganti 1 sesi keras jadi easy, tinjau tidur/stres, sarankan istirahat           |
| Pengguna melaporkan nyeri (bukan pegal biasa)        | Hentikan sesi keras, sarankan istirahat dan konsultasi ke tenaga kesehatan     |
| Sesi terlewat                                        | Jangan digandakan ke hari lain; sesi long run boleh digeser ≤ 2 hari bila aman |
| Hasil lomba/tes baru                                 | Hitung ulang zona pace                                                         |

Setiap adaptasi disimpan di `adaptations` dengan alasan dan dapat diurungkan.

## 10. Disclaimer & batas

- Tampilkan pernyataan bahwa aplikasi bersifat panduan kebugaran umum dan bukan nasihat medis.
- Screening PAR-Q ringkas saat onboarding; jawaban "ya" pada pertanyaan kardiovaskular/nyeri dada/pingsan → sarankan konsultasi dokter sebelum melanjutkan.
- Jangan pernah memberi diagnosis, dosis obat, atau rencana penurunan berat badan ekstrem.
- Pengguna di bawah 18 tahun: tampilkan panduan khusus atau batasi fitur (belum didukung di MVP).
