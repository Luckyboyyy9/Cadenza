# AGENTS.md — Aturan Kerja untuk Agent (Antigravity)

Letakkan file ini di root repositori. Jika Antigravity memakai file aturan sendiri (mis. `GEMINI.md` atau folder rules/workflows), salin isinya ke sana atau rujuk file ini. Nama dan lokasi persisnya bisa berbeda antar versi, jadi cek dokumentasi Antigravity terbaru.

## 1. Konteks proyek

Kamu membangun **Cadenza**, website + PWA pelatih lari pribadi (mirip Runna) berbahasa Indonesia. Baca sebelum bekerja:

1. `docs/PRD.md` — apa yang dibangun dan batas cakupan
2. `DESIGN.md` (di root) — token dan komponen UI (wajib diikuti)
3. `docs/ARCHITECTURE.md` — stack, struktur folder, model data
4. `docs/TRAINING_LOGIC.md` — aturan pelatihan dan keselamatan
5. Proyek **Cadenza** di Stitch (lewat Stitch MCP) — referensi visual layar; hanya untuk tugas UI

Bila ada konflik antar dokumen: PRD > TRAINING_LOGIC > ARCHITECTURE > DESIGN.md > layar Stitch. Jika instruksi pengguna bertentangan dengan dokumen, tanyakan dan usulkan pembaruan dokumen.

## 2. Cara bekerja

- Kerjakan **satu fase/fitur per tugas**. Sebelum menulis kode, buat rencana singkat (file yang akan disentuh, langkah, cara uji) dan tunggu persetujuan untuk perubahan besar.
- Perubahan kecil dan bertahap; setiap tugas berakhir dengan aplikasi yang berjalan (`npm run dev` tanpa error).
- Jangan menambah dependensi tanpa alasan; sebutkan nama, fungsi, dan ukurannya.
- Jangan mengubah stack, skema data, atau token desain tanpa memperbarui dokumen terkait.
- Setelah selesai, laporkan: apa yang diubah, cara menguji, hal yang belum selesai, dan asumsi yang diambil.
- Jika ragu tentang aturan pelatihan, **jangan menebak**; tandai `TODO(coach-review)` dan tanyakan.

## 3. Standar kode

- TypeScript `strict`; tanpa `any` kecuali dengan komentar alasan.
- Validasi semua input eksternal (form, webhook, output LLM) dengan Zod.
- `/lib/training` harus **fungsi murni** (tanpa I/O, tanpa `Date.now()` langsung; terima tanggal sebagai parameter) agar mudah diuji.
- Komponen kecil, satu tanggung jawab; server component secara default, client component hanya bila perlu interaksi.
- Penamaan: berkas `kebab-case`, komponen `PascalCase`, fungsi `camelCase`, tabel DB `snake_case`.
- Teks UI dalam Bahasa Indonesia melalui berkas i18n (jangan hardcode di komponen); kode dan komentar dalam Bahasa Inggris.
- Format & lint: Prettier + ESLint; jalankan sebelum menyatakan tugas selesai.

## 4. UI

- Gunakan **hanya** token dari `DESIGN.md` (CSS variables/Tailwind theme). Jangan menambah warna/font/radius baru.
- Mobile-first, uji di lebar 360 px dan 430 px, lalu desktop.
- Aksesibilitas: label, fokus terlihat, target sentuh ≥ 44 px, kontras AA.
- **Tanpa emoticon/emoji (seperti KORA):** Jangan gunakan emoji di UI, pesan coach, toast, atau placeholder. Selalu gunakan ikon Lucide.
- Hindari anti-pola di bagian 9 `DESIGN.md`.

### Aturan Stitch MCP

- Layar di Stitch adalah **referensi visual**, bukan sumber kebenaran token. Jika warna/font/spasi di Stitch berbeda dari `DESIGN.md`, ikuti `DESIGN.md` dan laporkan perbedaannya kepada saya.
- Jangan menyalin HTML/CSS hasil Stitch mentah-mentah. Terjemahkan ke komponen React + Tailwind yang memakai token, aksesibel (AA), dan mengikuti struktur folder di `ARCHITECTURE.md`.
- Gunakan Stitch MCP hanya untuk tugas tampilan. Untuk mesin latihan, database, dan integrasi, tidak perlu memanggilnya.
- Jangan pernah menulis API key Stitch di repositori; pakai konfigurasi MCP lokal atau `.env.local`.

## 5. Keamanan & privasi (tidak boleh dilanggar)

- Jangan pernah meletakkan secret, token OAuth, atau service role key di kode klien atau repositori. Pakai `.env.local` dan sertakan `.env.example` tanpa nilai.
- Semua tabel data pengguna wajib RLS. Setiap migrasi baru menyertakan kebijakan RLS.
- Jangan mengirim data identitas atau koordinat GPS ke LLM. Kirim ringkasan agregat seperlunya.
- Verifikasi tanda tangan/token webhook.
- Jangan menyimpan atau mencatat (log) token atau data kesehatan mentah di konsol.

### Kebijakan Data Penyedia LLM (Q3, FR-28, R10)

Daftar penyedia aktif pada kaskade LLM (`/api/coach/explain`, `/api/coach/quick-question`) beserta status pemeriksaan kebijakan datanya (diperiksa oleh pemilik pada **9 Desember 2026**):

- **Google Gemini (`GEMINI_API_KEY`, `gemini-2.5-flash`):** aktif untuk akun pemilik (`CADENZA_OWNER_USER_ID` / mode single-owner). Pemrosesan terjadi di server luar negeri; payload bebas PII, GPS, catatan bebas (`notes`), dan data Strava.
- **Groq (`GROQ_API_KEY`, `llama-3.3-70b-versatile`):** aktif sebagai fallback kaskade untuk akun pemilik setelah pemeriksaan kebijakan **9 Desember 2026**.
- **OpenRouter (`OPENROUTER_API_KEY`, `google/gemini-2.5-flash`):** meneruskan permintaan ke penyedia hilir pihak ketiga; aktif **hanya** untuk akun pemilik pada fase pribadi, dan **dinonaktifkan secara default untuk akun non-pemilik** (multi-user) kecuali diaktifkan eksplisit di `LLM_REVIEWED_PROVIDERS` setelah audit UU PDP.

## 6. Aturan khusus mesin latihan & kepatuhan data

- Semua rencana dan adaptasi **harus** melewati `validatePlan()` sebelum disimpan atau ditampilkan.
- LLM tidak boleh menentukan jarak, durasi, atau pace. LLM hanya menulis teks penjelasan berdasarkan data terstruktur.
- **Compliance Firewall Strava API:** Data aktivitas yang berasal dari Strava (`provider = 'strava'`) **dilarang** dikirim ke prompt LLM/AI (termasuk _inference-only_ atau RAG). Data Strava hanya boleh diproses oleh mesin deterministik (`/lib/training`) dan ditampilkan kepada pemilik akunnya.
- Setiap aturan di `TRAINING_LOGIC.md` bagian 8 (12 aturan keselamatan) punya minimal satu unit test (kasus lolos dan gagal).
- Jangan menghapus atau melonggarkan aturan keselamatan demi "membuat tes lolos".

## 7. Pengujian & definisi selesai

Sebuah tugas dianggap selesai bila:

- [ ] Fitur berjalan sesuai kriteria penerimaan di PRD
- [ ] Unit test (terutama `/lib/training`) lulus
- [ ] Tidak ada error TypeScript/ESLint
- [ ] Tampilan dicek di viewport mobile dan desktop, mode terang dan gelap
- [ ] Dokumen terkait diperbarui bila ada keputusan baru
- [ ] Ringkasan perubahan ditulis

Untuk fitur PWA: jalankan audit Lighthouse dan laporkan skornya.

## 8. Yang tidak boleh dilakukan tanpa izin

- Menghapus data/tabel, mengubah migrasi lama, atau `force push`.
- Menjalankan perintah yang memengaruhi lingkungan produksi.
- Menambahkan fitur di luar fase saat ini (lihat `docs/BUILD_PROMPTS.md`).
- Memberi klaim medis atau janji hasil (mis. "dijamin sub-50").

## 9. Struktur dokumen di repo

```
/AGENTS.md
/DESIGN.md
/docs
  PRD.md
  ARCHITECTURE.md
  TRAINING_LOGIC.md
  BUILD_PROMPTS.md
```

Proyek Stitch: Cadenza, ID 15753568771127320977

## 10. Active Agent Skills (`.agents/skills/`)

Gunakan skill yang relevan di `.agents/skills/` sebelum mengerjakan tugas pada domain terkait:

- **Database, Migrasi & RLS (Prompt 0.3+):** `supabase-postgres-best-practices` (plus skill resmi `supabase`) — wajib `(SELECT auth.uid()) = user_id`, `TO authenticated`, `WITH CHECK`, indeks berawalan `user_id`, dan audit `get_advisors`.
- **Mesin Latihan, Next.js & Kontrak TS (Fase 1+):** `typescript-strict-contracts`, `nextjs-turbopack`, `superpowers-systematic-debugging`, `incremental-implementation`, `search-first`, `code-review-and-quality`, `differential-review`.
- **UI, Mobile, Aksesibilitas & Alur Klik (Fase 2 & 6):** `vercel-react-best-practices`, `frontend-ui-engineering`, `emil-design-eng`, `taste-design`, `mobile-responsive`, `responsive-craft`, `accessibility-engineering`, `performance-optimization`, `webapp-testing`, `e2e-testing`, `click-path-audit`, serta suite `antislop` & `unslop` (`antislop`, `antislop-ui`, `antislop-copywriting`, `antislop-layoutmobile`, `antislop-code`, `antislop-human`, `unslop`).
- **Keamanan, Auth, Bug Hunting, Audit Produksi & LLM (Prompt 0.3, Fase 4, 5 & Wave 1+):** `security-and-hardening`, `sharp-edges`, `claude-bughunter`, `cost-aware-llm-pipeline`, `promptfoo-ai-eval`, `production-audit`, `web-perimeter-owasp-2025-audit` (dan `threat-model` global).
- **Verifikasi & Pengujian Regresi:** `verification-loop`, `ai-regression-testing` (dijalankan bersama `./scripts/verify_all.sh`).
- **Ilustrasi Gerakan Strength/Mobility (Fase 5.1):** `create-svg-illustrations`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
