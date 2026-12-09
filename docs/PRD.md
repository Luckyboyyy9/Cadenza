# PRD — Cadenza: AI Running Coach PWA

> Versi 0.3 · Sumber kebenaran produk (diperbarui sesuai kondisi implementasi aktif dan hasil audit produk). Agent wajib membaca file ini + [AGENTS.md](../AGENTS.md) + [DESIGN.md](../DESIGN.md) sebelum mengerjakan tugas.

---

## 1. Ringkasan & Keputusan Produk

Cadenza adalah website sekaligus Progressive Web App (PWA) yang berperan sebagai **pelatih lari pribadi** berbahasa Indonesia. Pengguna memasukkan level kebugaran, jadwal mingguan, dan target jarak/lomba, lalu mesin latihan deterministik menyusun jadwal terperiode yang aman dari cedera, menyesuaikannya saat kondisi berubah, dan memantau progres dari jam tangan atau catatan manual.

### Keputusan Strategis (Menjawab Pertanyaan Terbuka)

| Keputusan                                | Ketetapan Aktif                                                                                                                       | Dampak Teknis & Prioritas                                                                                                                    |
| :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------- |
| **Q1 · Nama Produk**                     | **Cadenza**                                                                                                                           | Domain/merek dagang resmi dicek terpisah sebelum pembukaan ke publik.                                                                        |
| **Q2 · Target Awal (Pribadi vs Publik)** | **Pribadi lebih dulu (single-owner production)**, dengan fondasi arsitektur siap multi-user (Supabase Auth + RLS + kepatuhan UU PDP). | Fokus pada keandalan jam tangan Garmin/Intervals.icu, keamanan beban pribadi, dan kejelasan UI daripada fitur sosial/komunitas atau billing. |
| **Q3 · Penyedia & Anggaran LLM**         | **Google Gemini (`gemini-2.5-flash` opsional via server env)** + **fallback template deterministik lokal (`Rp 0/bulan`)**.            | Penjelasan per sesi di-cache (`coach_notes`) tanpa PII/GPS. Batas biaya maksimal **Rp 15.000/bulan** (~`≤ Rp 5.000/pengguna/bulan`).         |

---

## 2. Masalah

1. Rencana lari generik (PDF/template) tidak menyesuaikan jadwal harian, cuaca tropis, dan kondisi nyata pelari.
2. Pelari sering cedera atau kelelahan berlebih karena menaikkan volume terlalu cepat atau lari santai terlalu kencang.
3. Data smartwatch banyak terkumpul, tetapi jarang diterjemahkan menjadi zona latihan harian dan peringatan beban aman.
4. Latihan kekuatan dan mobilitas sering terabaikan karena terpisah dari jadwal lari.

---

## 3. Target Pengguna

- **Utama (Fase Pribadi):** Pemilik aplikasi — pelari rutin yang memakai jam tangan Garmin/COROS/Polar atau catatan manual, menginginkan jadwal berbasis zona detak jantung & pace yang aman tanpa antarmuka yang membingungkan.
- **Sekunder (Siap Multi-User Nanti):**
  - **Pemula (Rani):** Baru mulai lari 5K/10K (termasuk jalur tanpa jam tangan berbasis Pace/Skala Usaha).
  - **Menengah (Budi):** Ingin menjaga konsistensi dan memperbaiki waktu 10K/Half Marathon secara aman.
  - **Sibuk (Dewi):** Jadwal kerja padat, butuh opsi pindah/tukar hari dan mode jeda saat sakit/sibuk.

---

## 4. Glosarium & Kebijakan Bahasa UI

Cadenza **dilarang** menampilkan singkatan teknis yang membingungkan tanpa penjelasan untuk pengguna awam, dan **dilarang** memakai emoticon/emoji (semua memakai ikon Lucide).

| Istilah di UI                                                                                    | Boleh Tampil / Wajib Diterjemahkan | Aturan Penulisan di UI Cadenza                                                                                           |
| :----------------------------------------------------------------------------------------------- | :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| `Pace`, `Long Run`, `Easy Run` (`Lari Santai`), `Tempo`, `Interval`, `Half Marathon`, `Marathon` | **Boleh tampil langsung**          | Istilah lari standar; untuk sesi utama selalu dilengkapi badge teks Bahasa Indonesia (mis. `Lari Santai`, `Lari Tempo`). |
| `Zona 1–5`, `denyut/menit`                                                                       | **Boleh tampil langsung**          | Jangan disingkat `bpm` atau `Z2` sendirian pada teks kartu utama; tulis `Zona 2` dan `denyut/menit`.                     |
| `RPE`                                                                                            | **Terjemahkan**                    | Tulis **"Skala Usaha"** (`1–10`) di tampilan pengguna.                                                                   |
| `CTL` / `ATL` / `TSB`                                                                            | **Terjemahkan**                    | Tulis **"Daya Tahan (6 minggu)"**, **"Beban Mingguan (7 hari)"**, dan **"Kesiapan Tubuh"** pada grafik & ringkasan.      |
| `VO2max`                                                                                         | **Jelaskan**                       | Tulis **"Kapasitas Aerobik (VO2max)"** dengan ringkasan satu kalimat yang mudah dipahami.                                |
| `LTHR`                                                                                           | **Jelaskan**                       | Tulis **"Ambang Detak Jantung Laktat"**.                                                                                 |

---

## 5. Tujuan & Non-Tujuan

**Tujuan:**

- **G1:** Onboarding 5 langkah (< 3 menit) menghasilkan rencana latihan 100% tervalidasi 12 aturan keselamatan.
- **G2:** Rencana beradaptasi otomatis saat sesi terlewat, beban berat berturut-turut, maupun saat mode sakit/cedera aktif.
- **G3:** Impor file **`.fit` / `.gpx` / `.tcx`** sebagai jalur utama bebas-vendor untuk semua jam tangan, ditambah sinkronisasi otomatis gratis via **Intervals.icu** (serta **Strava OAuth** opsional dengan _Compliance Firewall_).
- **G4:** Aplikasi dapat di-install sebagai **PWA** dan tetap berguna saat offline.

**Non-Tujuan:**

- Bukan aplikasi pelacak GPS realtime saat lari (memakai jam tangan/aplikasi perekam lari yang sudah ada).
- Bukan pengganti dokter/fisioterapis; tidak pernah memberi diagnosis medis atau janji waktu finis pasti.
- Tidak ada fitur sosial/feed antar-pengguna, sistem XP/Level, confetti, atau streak harian yang memaksa pengguna lari saat kelelahan.

---

## 6. Cakupan per Fase

| Fase              | Isi & Fitur Utama                                                                                                                                                                                                                                                                                                    | Status Umum |
| :---------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------- |
| **MVP (v0.1)**    | Auth RLS, Onboarding 5 langkah, Generator & Validator 12 aturan, `/today`, `/plan` (minggu 7-hari & bulan), `/plan/[sessionId]` (log manual, pindah/lewati/tukar), impor `.fit/.gpx/.tcx` + Intervals.icu, dark/light mode, PWA offline                                                                              | **Selesai** |
| **v0.2**          | Adaptasi otomatis + undo, pustaka 34 latihan Strength & Mobility (foto gerak atlet manusia, pasangan di hari Easy Run), `/api/coach/explain` (LLM opsional + template fallback), Web Push & popup sync jam tangan                                                                                                    | **Selesai** |
| **v0.3**          | `/progress` ramah awam (Daya Tahan/Beban/Kesiapan, tren Pace vs HR, Prediksi Lomba, Distribusi Zona HR 180 hari, Kapasitas Aerobik), analitik tanpa rencana, penjaga anomali HR jam tangan, mode Sakit/Cedera, pemulihan pasca-lomba, aturan konflik offline                                                         | **Selesai** |
| **Later (v1.0+)** | Chat Coach interaktif, pengiriman jadwal mingguan 2-arah otomatis ke jam, integrasi partner/native Garmin/COROS/Apple Health, kartu bagikan 9:16 (P2 opsional), serta integrasi metrik pemulihan pagi (`restingHR`, `hrv`, `sleepSecs` — sudah terverifikasi tersedia gratis via endpoint `/wellness` Intervals.icu) | **Belum**   |

---

## 7. Kebutuhan Fungsional, Prioritas & Kriteria Penerimaan

Legenda Prioritas: **`P0`** = wajib aman/inti produk · **`P1`** = penting untuk pengalaman utama · **`P2`** = lanjutan / opsional.  
Legenda Status: **`Selesai`** · **`Sedang`** · **`Belum`**.

### 7.1 Autentikasi & Profil

| ID       | Prio | Status  | Kebutuhan                                                                                                                                                                                | Kriteria Penerimaan Terukur                                                                                                   |
| :------- | :--- | :------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| **FR-1** | P0   | Selesai | Login email magic link / Google dengan Supabase Auth + proteksi RLS pada seluruh tabel pengguna.                                                                                         | Tes RLS (`tests/rls.test.ts`) membuktikan Pengguna A mendapat `0` baris saat membaca/mengubah data Pengguna B.                |
| **FR-2** | P0   | Selesai | Profil: nama, satuan (km/mi), zona waktu (`Asia/Jakarta`), bahasa (`id`), serta batas minimal jarak lari & Long Run opsional per akun (`min_run_distance_m`, `min_long_run_distance_m`). | Batas minimal jarak hanya berlaku pada akun yang diatur, tanpa mengubah perilaku akun lain, dan tetap lolos `validatePlan()`. |

### 7.2 Onboarding & Penjaga Data Awal

| ID        | Prio | Status  | Kebutuhan                                                                                                                                                                                                                         | Kriteria Penerimaan Terukur                                                                                                                                    |
| :-------- | :--- | :------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-3**  | P0   | Selesai | Wizard bertahap 5 langkah: (1) Target, (2) Level, (3) Jadwal, (4) Ritme & Zona Detak Jantung, (5) Ringkasan & Konfirmasi.                                                                                                         | Alur lengkap Steps 1→5 dapat ditempuh < 3 menit dan menghasilkan rencana aktif tersimpan di DB.                                                                |
| **FR-4**  | P0   | Selesai | Input target: jarak (5K, 10K, 21K, 42K, Custom), tanggal lomba (opsional) atau blok 8–16 minggu, target waktu finis (opsional).                                                                                                   | Tanggal lomba < 14 hari dari mulai ditolak dengan pesan aman Bahasa Indonesia.                                                                                 |
| **FR-5**  | P0   | Selesai | Input level: volume 4 minggu, lari terpanjang, hasil lomba/tes, atau otomatis dari riwayat jam tangan tersinkron.                                                                                                                 | Jika riwayat jam tangan ada, `weeklyKm4w`, `longestRunKm`, dan `easyPaceSecPerKm` terisi awal dan tetap lolos Langkah 4→5.                                     |
| **FR-5b** | P0   | Selesai | **Jalur penuh tanpa smartwatch:** Pengguna tanpa jam tangan/HR monitor dapat memilih panduan berbasis **Pace / Skala Usaha** dengan kalibrasi zona lengkap.                                                                       | Pelari dengan 0 aktivitas tersinkron dan tanpa HR kustom tetap bisa menyelesaikan onboarding dan menerima target pace + Skala Usaha di setiap sesi.            |
| **FR-6**  | P0   | Selesai | Input jadwal: hari tersedia (2–6 hari, wajib sisakan ≥ 1 hari istirahat), hari Long Run pilihan, batas durasi kerja maksimal per hari.                                                                                            | Validator menolak/memperbaiki bila hari lari dijadwalkan di luar hari tersedia atau melebihi batas menit hari itu.                                             |
| **FR-7**  | P0   | Selesai | Preferensi: frekuensi lari/minggu, sertakan Kekuatan & Mobilitas, toleransi risiko (Konservatif/Normal/Agresif), serta editor zona detak jantung jam tangan (Z2–Z5).                                                              | Mengubah mode `heart_rate`/`pace` dan BPM zona di Langkah 4 langsung memperbarui ringkasan zona di Langkah 5 tanpa menghilangkan sesi kecepatan mingguan aman. |
| **FR-8**  | P0   | Selesai | Screening kesiapan ringkas (PAR-Q) dengan disclaimer non-medis; jawaban berisiko memunculkan saran konsultasi tenaga kesehatan.                                                                                                   | Pengguna wajib mencentang persetujuan non-medis sebelum menekan "Mulai rencana".                                                                               |
| **FR-8b** | P0   | Selesai | **Validasi kewajaran data jam tangan (HR Spike Guard):** Saring lonjakan palsu sensor optik (mis. HR rata-rata aktivitas `< 45` atau `> 220` denyut/menit, serta batas HR maks realistis `130–225`) disertai opsi koreksi manual. | Aktivitas dengan sensor spike ekstrem tidak merusak perhitungan HR maks/zona default saat onboarding dan sinkronisasi.                                         |

### 7.3 Generator Rencana & Validator Keselamatan

| ID        | Prio | Status  | Kebutuhan                                                                                                                                                                                                                                                                                    | Kriteria Penerimaan Terukur                                                                                                                     |
| :-------- | :--- | :------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-9**  | P0   | Selesai | Rencana terperiode (`base → build → peak → taper`), tetap menyertakan sesi kualitas terstruktur (Tempo, Interval, Strides) secara aman meski panduan utama berbasis Detak Jantung, serta patuh batas jarak minimal per akun.                                                                 | Rencana 5K/10K/HM/Marathon untuk semua profil (pemula, menengah, lanjut) dan skenario batas minimal `5 km / 10 km` 100% lolos `validatePlan()`. |
| **FR-10** | P0   | Selesai | Tipe sesi lengkap: `easy`, `long_run`, `tempo`, `interval`, `hill_strides`, `recovery`, `race`, `cross_training`, `strength`, `mobility`, `rest`.                                                                                                                                            | Semua tipe didukung penuh di schema, generator, kalender 7-hari, dan detail sesi.                                                               |
| **FR-11** | P0   | Selesai | Setiap sesi memuat tujuan, jarak/durasi, struktur langkah, target detak jantung (Z2–Z5) + acuan pace terkalibrasi + Skala Usaha, dan alasan sesi.                                                                                                                                            | `/today`, `/plan`, dan `/plan/[sessionId]` menampilkan target HR, pace, dan Skala Usaha secara konsisten.                                       |
| **FR-12** | P0   | Selesai | 12 aturan keselamatan deterministik di [TRAINING_LOGIC.md](./TRAINING_LOGIC.md) (batas lonjakan mingguan ≤ 10%, lonjakan sesi tunggal ≤ 10% vs rekor 30 hari, minggu cutback tiap 4 minggu, ≥ 1 hari libur penuh, tanpa 2 sesi keras berurutan, batas Long Run ≤ 35%, koreksi cuaca tropis). | Setiap aturan memiliki minimal 1 unit test kasus lolos dan gagal di `tests/training-validate.test.ts`.                                          |
| **FR-13** | P0   | Selesai | `validatePlan()` wajib dipanggil sebelum rencana/adaptasi disimpan; pelanggaran diperbaiki otomatis oleh `repairPlan()`.                                                                                                                                                                     | Tidak ada rencana tidak valid yang tersimpan ke database.                                                                                       |

### 7.4 Kalender, Detail Sesi & Progres

| ID         | Prio | Status  | Kebutuhan                                                                                                                                                                                                                                       | Kriteria Penerimaan Terukur                                                                                                                      |
| :--------- | :--- | :------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-14**  | P0   | Selesai | Tampilan minggu (agenda lengkap 7 hari termasuk hari libur) dan bulan di `/plan` dengan badge status & filter intensitas akurat.                                                                                                                | Jumlah kategori filter pada minggu berjalan selalu cocok dengan total `Semua (7)`.                                                               |
| **FR-15**  | P0   | Selesai | Detail sesi di `/plan/[sessionId]` dengan struktur bertahap, target Detak Jantung + Pace + Skala Usaha, kalkulator cuaca tropis, dan pustaka latihan, tersedia offline.                                                                         | Halaman dapat dibuka dan tetap informatif saat offline setelah ter-cache.                                                                        |
| **FR-16**  | P0   | Selesai | Pindah/lewati/tukar sesi dengan perhitungan ulang volume minggu dan validasi aturan keselamatan.                                                                                                                                                | Aksi jadwal di `/plan/[sessionId]` menolak pemindahan yang membuat 2 sesi keras berdekatan atau melebihi batas hari.                             |
| **FR-17**  | P0   | Selesai | Log manual sesi (jarak, durasi, Skala Usaha, perasaan, catatan) serta tandai selesai cepat.                                                                                                                                                     | Log manual langsung memperbarui status sesi, metrik progres mingguan, dan tabel `session_logs`.                                                  |
| **FR-17b** | P1   | Selesai | Halaman `/progress` memuat analitik ramah awam dan **tetap aktif meski pengguna belum membuat rencana** bila sudah ada data lari dari jam tangan.                                                                                               | Pengguna dengan 0 rencana aktif tetapi ≥ 1 aktivitas jam tangan melihat kartu Daya Tahan/Kelelahan/Kesiapan, tren efisiensi, dan Prediksi Lomba. |
| **FR-34**  | P1   | Selesai | **Distribusi Zona Detak Jantung (180 hari) & Estimasi Kapasitas Aerobik (VO2max)** di `/progress` lengkap dengan ringkasan 1 kalimat dan tabel alternatif aksesibel.                                                                            | Kedua blok tampil di `/progress` tanpa singkatan membingungkan dan lulus audit aksesibilitas tabel.                                              |
| **FR-35**  | P1   | Selesai | **Ulasan Sesi Otomatis ("Apakah Easy Run-mu benar-benar santai?"):** Bandingkan rencana vs aktual (jarak, pace, rata-rata HR vs target zona) dan deteksi kenaikan HR di paruh kedua lari (_cardiac drift_ / decoupling) maupun pelampauan zona. | Setiap sesi yang punya aktivitas jam tangan menampilkan kartu Ulasan Sesi Otomatis di `/plan/[sessionId]` dengan status zona & _cardiac drift_.  |
| **FR-36**  | P1   | Selesai | **Ringkasan Mingguan Otomatis:** Capaian volume/sesi minggu ini, 1 hal konkret yang perlu diperbaiki, dan pratinjau minggu depan (deterministik + opsi poles bahasa LLM berbiaya rendah).                                                       | Tampil di `/today` & `/progress` lengkap dengan capaian minggu ini, 1 fokus perbaikan, dan pratinjau minggu berikutnya.                          |
| **FR-37**  | P1   | Selesai | **Ekspor Kalender (`.ics`):** Tautan unduh/langganan kalender standar iCalendar agar jadwal lari Cadenza muncul berdampingan di Google/Apple Calendar.                                                                                          | Tombol ekspor menghasilkan file `.ics` valid (`BEGIN:VCALENDAR` / `VEVENT`) berisi seluruh sesi aktif non-istirahat.                             |
| **FR-40**  | P1   | Selesai | **Hasil Lomba Memperbarui Prediksi:** Input hasil lomba/tes terbaru menghitung ulang skor VDOT, pace zone, Kapasitas Aerobik, dan Prediksi Lomba 5K–Marathon secara langsung tanpa menimpa zona HR kustom pengguna.                             | Mengisi formulir hasil lomba di `/progress` langsung memperbarui Prediksi Lomba & Kapasitas Aerobik serta menjaga `hr_zones_source = 'custom'`.  |

### 7.5 Adaptasi, Mode Sakit/Cedera & Pasca-Lomba

| ID         | Prio | Status  | Kebutuhan                                                                                                                                                                                              | Kriteria Penerimaan Terukur                                                                                                                                |
| :--------- | :--- | :------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-18**  | P0   | Selesai | Bandingkan rencana vs aktual mingguan dan sesuaikan beban minggu berikutnya (`adaptPlan()`).                                                                                                           | Skenario uji terlewat/kelelahan menghasilkan perubahan beban aman yang lolos `validatePlan()`.                                                             |
| **FR-19**  | P1   | Selesai | Deteksi sinyal risiko (Skala Usaha tinggi berturut-turut, nyeri, atau absen > 10 hari) beserta opsi batal (`undo`).                                                                                    | Setiap adaptasi mencatat `before`, `after`, dan `reason` yang bisa dibatalkan pengguna.                                                                    |
| **FR-20**  | P1   | Selesai | Banner penyesuaian di `/today` dan `/plan` menampilkan alasan yang jelas sebelum diterapkan/diurungkan.                                                                                                | Pengguna melihat alasan penyesuaian dan tombol `Urungkan`.                                                                                                 |
| **FR-20b** | P0   | Selesai | **Mode "Saya Sakit / Cedera":** Tombol eksplisit pada `/today` & `/plan` untuk menjeda latihan (`3–7` hari mendatang diubah ke istirahat/pemulihan aman) dan menyusun ulang sisa jadwal tanpa penalti. | Mengklik konfirmasi mode sakit/cedera mengubah sesi lari terencana 3–7 hari ke depan menjadi pemulihan/istirahat aman dan menampilkan banner status aktif. |
| **FR-20c** | P1   | Selesai | **Alur Pemulihan Pasca-Lomba:** Setelah `race_date` rencana aktif terlewati, tampilkan panduan fase pemulihan aman `7–14` hari sebelum pengguna membuat siklus target baru.                            | Pengguna dengan `todayIso > race_date` melihat kartu/panduan fase pemulihan pasca-lomba dengan CTA mulai blok baru secara aman.                            |

### 7.6 Integrasi Jam Tangan & Notifikasi

| ID        | Prio | Status  | Kebutuhan                                                                                                                                                                                                                                                      | Kriteria Penerimaan Terukur                                                                                                                                                  |
| :-------- | :--- | :------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FR-21** | P0   | Selesai | **Jalur Utama Universal:** Impor langsung file **`.fit` / `.gpx` / `.tcx`** untuk seluruh smartwatch (Garmin, COROS, Polar, Suunto, Apple Watch) dengan ekstraksi jarak, durasi, detak jantung, cadence, elevasi, serta pencocokan otomatis ke sesi terencana. | Unggah file `.fit`/`.gpx`/`.tcx` mem-parsing metrik utama dan mencocokkan ke sesi di hari terkait secara idempoten.                                                          |
| **FR-22** | P1   | Selesai | **Sinkronisasi Otomatis Gratis via Intervals.icu** (backfill 180 hari, zona HR jam tangan, push workout terstruktur, notifikasi lari baru) serta **Strava OAuth** opsional dengan _Compliance Firewall_ (data `provider = 'strava'` dilarang dikirim ke LLM).  | Sinkronisasi otomatis tidak pernah menimpa `hr_zones_source = 'custom'` milik pengguna dan tidak pernah mengirim data Strava ke prompt LLM (`tests/coach-firewall.test.ts`). |
| **FR-23** | P2   | Belum   | Sambungan partner API langsung Garmin, COROS, Fitbit, dan aplikasi native Apple Watch / Apple Health.                                                                                                                                                          | Ditunda ke fase `Later`.                                                                                                                                                     |

### 7.7 Kekuatan & Mobilitas

| ID        | Prio | Status  | Kebutuhan                                                                                                                                                                                                  | Kriteria Penerimaan Terukur                                                                                           |
| :-------- | :--- | :------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| **FR-24** | P1   | Selesai | Pustaka minimal 30 gerakan (saat ini 34 gerakan: kekuatan, mobilitas, yoga, pilates, plyometrics) dengan foto atlet manusia (posisi awal ↔ puncak), otot target, alat, instruksi, dan catatan keselamatan. | Seluruh gambar dimuat eager dengan `HTTP 200` tanpa kotak kosong dan tanpa gaya stickman/emoji.                       |
| **FR-25** | P1   | Selesai | Sesi kekuatan 1–2×/minggu fokus pelari; mobilitas 10–30 menit.                                                                                                                                             | Terintegrasi dalam detail sesi lari santai dan sesi kekuatan khusus.                                                  |
| **FR-26** | P0   | Selesai | **Penjadwalan berpasangan aman:** Kekuatan & mobilitas diprioritaskan di hari **Easy Run** yang aman (bukan pada hari lari keras atau H-1 sebelum sesi keras/Long Run), menjaga hari libur tetap bersih.   | Unit test di `tests/training-generate.test.ts` membuktikan Kekuatan/Mobilitas terpasang pada hari Easy Run yang aman. |

### 7.8 Coach & Saran Harian

| ID        | Prio | Status  | Kebutuhan                                                                                                                                                                                                                | Kriteria Penerimaan Terukur                                                                                                     |
| :-------- | :--- | :------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **FR-27** | P1   | Selesai | Kartu saran harian di `/today` dan penjelasan per sesi di `/plan/[sessionId]` (tujuan, tips cuaca/hidrasi, peringatan kelelahan).                                                                                        | Tampil Bahasa Indonesia yang tenang, suportif, dan bebas emoji.                                                                 |
| **FR-28** | P0   | Selesai | Endpoint `/api/coach/explain` memakai JSON tervalidasi Zod; LLM dilarang mengubah jarak, durasi, atau pace; fallback template deterministik selalu siap bila API key LLM kosong.                                         | Payload tidak mengandung email/GPS/data Strava; seluruh angka tetap identik dengan rencana tervalidasi.                         |
| **FR-38** | P2   | Selesai | **Jam Lari Terbaik Hari Ini (Cuaca Tropis):** Mengambil prakiraan cuaca per jam gratis (Open-Meteo berdasar kota/zona waktu tanpa GPS presisi) dan merekomendasikan jendela jam terdingin & tidak lembap/hujan hari ini. | `/today` menampilkan saran jam lari paling sejuk hari ini beserta prakiraan suhu & kelembapan (fallback anggun bila offline).   |
| **FR-39** | P2   | Selesai | **Cek Ulang Zona (Setiap 8–12 Minggu):** Menyarankan tes singkat 30 menit atau input hasil lomba terbaru bila snapshot terakhir berumur ≥ 8 minggu, dengan tetap menghormati `hr_zones_source = 'custom'`.               | Fungsi `shouldSuggestZoneRecheck()` memberi sinyal setelah ≥ 56 hari dan menampilkan pengingat tenang di `/today` & `/profile`. |

### 7.9 PWA, Offline Conflict & Konsistensi Aman

| ID        | Prio | Status  | Kebutuhan                                                                                                                                                                                                                                                                                                                                                                                                                         | Kriteria Penerimaan Terukur                                                                         |
| :-------- | :--- | :------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| **FR-29** | P0   | Selesai | Web app manifest, ikon maskable, splash, `display: standalone`, tema warna `#0A0B0F`.                                                                                                                                                                                                                                                                                                                                             | Manifest dan ikon lolos pemeriksaan PWA Chrome/Lighthouse.                                          |
| **FR-30** | P0   | Selesai | Service worker (precache shell + cache rencana 14 hari) dan antrean sinkronisasi log offline (IndexedDB). **Aturan konflik offline:** Jika log offline masuk untuk sesi yang sudah memiliki aktivitas sinkronisasi jam tangan, **data objektif jam tangan (`distance_m`, `moving_time_s`, `avg_hr`) tetap dipertahankan** dan hanya Skala Usaha (`rpe`), perasaan (`feeling`), serta catatan (`notes`) pengguna yang digabungkan. | Uji sinkronisasi offline tidak pernah menimpa jarak/durasi/HR hasil jam tangan pada sesi yang sama. |
| **FR-31** | P1   | Selesai | Web Push pengingat sesi & info lari baru (izin diminta setelah nilai terlihat). **Keterbatasan platform:** Pada perangkat **iOS**, Web Push hanya aktif setelah PWA dipasang ke Layar Utama (_Add to Home Screen_) pada **iOS 16.4+**.                                                                                                                                                                                            | Penjelasan instalasi Layar Utama iOS tampil jelas di kartu izin notifikasi di `/profile`.           |
| **FR-32** | P0   | Selesai | **Konsistensi Mingguan Aman:** Menghitung persentase kepatuhan mingguan (`target ≥ 70%`) di mana hari istirahat terencana, minggu cutback, dan jeda sakit tetap menjaga status konsistensi tanpa memaksa pengguna lari setiap hari.                                                                                                                                                                                               | Hari istirahat & cutback tidak pernah dianggap kegagalan konsistensi.                               |
| **FR-33** | P2   | Belum   | Kartu Ringkasan 9:16 untuk dibagikan ke media sosial tanpa menampilkan peta lokasi sensitif.                                                                                                                                                                                                                                                                                                                                      | Ditunda ke fase `Later`; saat ini tidak dibangun di MVP.                                            |

---

## 8. Kebutuhan Non-Fungsional

- **Performa & Anggaran Font:** LCP `< 2,5 detik` di 4G; JS awal `< 200 KB` gzipped untuk rute utama; hanya memuat **1 keluarga font (`Plus Jakarta Sans`)** untuk menekan bobot unduhan font.
- **Aksesibilitas:** WCAG 2.2 AA; kontras warna terverifikasi otomatis (`tests/contrast.test.ts`), fokus terlihat, target sentuh `≥ 44 px`, menghormati `prefers-reduced-motion`, tanpa warna sebagai satu-satunya penanda zona/status.
- **Privasi & Keamanan:** Token terenkripsi di sisi server (`TOKEN_ENCRYPTION_KEY`), tanpa secret di klien, RLS ketat di seluruh tabel, ekspor/hapus data siap, patuh UU PDP Indonesia.
- **Keandalan:** Sinkronisasi idempoten dan aman diulang; kegagalan pihak ketiga tidak merusak rencana aktif.

---

## 9. Metrik Keberhasilan

| Konteks                         | Metrik                           | Target Terukur                                                                                                                  |
| :------------------------------ | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **Fase Pribadi (Utama)**        | Konsistensi mingguan             | **`≥ 80%` sesi terencana selesai selama 8 minggu berturut-turut** (termasuk menyelesaikan hari istirahat/cutback sesuai jadwal) |
| **Fase Pribadi (Keselamatan)**  | Keselamatan beban & bebas cedera | **`100%` rencana/adaptasi lolos 12 aturan validator** dan **`0` insiden kelelahan/nyeri akibat lonjakan volume `> 10%`**        |
| **Kesiapan Multi-User (Nanti)** | Aktivasi & retensi               | `≥ 70%` pengguna yang mulai onboarding menyelesaikan hingga rencana aktif, aktif hingga minggu ke-4                             |

---

## 10. Risiko Teknis & Mitigasi

| #       | Risiko                                                                                                                            | Mitigasi Terpasang & Ketentuan                                                                                                                                                               |
| :------ | :-------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R1**  | API resmi Garmin/COROS butuh kemitraan korporasi; Apple Health butuh app native                                                   | Jadikan **impor file `.fit/.gpx/.tcx` sebagai jalur utama universal**, dibantu **Intervals.icu** untuk sinkronisasi otomatis gratis selama tersedia.                                         |
| **R1b** | **Ketergantungan pada layanan pihak ketiga gratis (Intervals.icu):** dapat berubah kebijakan, rate-limit, atau gangguan sementara | Jika Intervals.icu bermasalah/berubah kebijakan, aplikasi tidak lumpuh karena pengguna tetap bisa mengunggah file `.fit/.gpx/.tcx` langsung (FR-21) tanpa kehilangan analitik maupun jadwal. |
| **R2**  | Kebijakan API Strava (Nov 2024–2026) melarang data Strava masuk ke AI/LLM                                                         | _Compliance Firewall_: data `provider = 'strava'` dilarang dikirim ke LLM & hanya ditampilkan ke pemilik akun.                                                                               |
| **R3**  | **Anomali sensor HR optik jam tangan** (lonjakan cadence-lock `> 220` atau bacaan tidak wajar) merusak zona latihan               | Penjaga kewajaran HR (`FR-8b`) menyaring angka di luar rentang fisiologis dan menyediakan koreksi manual zona di Onboarding & Profil.                                                        |
| **R4**  | **Web Push di iOS terbatas** hanya untuk PWA yang terpasang di Layar Utama (`iOS 16.4+`)                                          | Kartu izin notifikasi menyertakan instruksi jelas memasang ke Layar Utama sebelum meminta izin push pada iOS.                                                                                |
| **R5**  | **Konflik sinkronisasi offline** saat pengguna mencatat manual lalu hasil jam tangan masuk belakangan                             | Telemetri objektif jam tangan memenangkan jarak/durasi/HR, sedangkan catatan & Skala Usaha manual tetap digabung (`FR-30`).                                                                  |
| **R6**  | Anggaran performa vs aset font/gambar                                                                                             | Satu font `Plus Jakarta Sans` + aset gambar gerakan lokal ringkas (`30–140 KB` per frame) agar LCP & bundle JS tetap di bawah target.                                                        |
