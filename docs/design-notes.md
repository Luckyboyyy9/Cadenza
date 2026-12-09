# Design Notes & Audit Kontras WCAG 2.1 AA (Palet KORA: Cyan × Violet)

Semua pasangan warna diverifikasi secara otomatis oleh `tests/contrast.test.ts` yang membaca langsung token `:root` dan `[data-theme="dark"]` dari `app/globals.css`.

## 1. Mode Terang (`:root` — Cool Ice-Slate × Deep Ocean × Royal Violet)

| Pasangan (Foreground / Background) | Nilai Hex                                                                   | Batas WCAG AA | Status             |
| :--------------------------------- | :-------------------------------------------------------------------------- | :------------ | :----------------- |
| Foreground / Background (L0)       | `#0F172A` / `#F8FAFC`                                                       | ≥ 4.5:1       | **LULUS**          |
| Foreground / Surface (L1)          | `#0F172A` / `#FFFFFF`                                                       | ≥ 4.5:1       | **LULUS**          |
| Muted / Surface-2 (L2)             | `#475569` / `#F1F5F9`                                                       | ≥ 4.5:1       | **LULUS**          |
| On-Primary / Primary (Deep Ocean)  | `#FFFFFF` / `#0369A1`                                                       | ≥ 4.5:1       | **LULUS (5.93:1)** |
| On-Secondary / Secondary (Violet)  | `#FFFFFF` / `#7C3AED`                                                       | ≥ 4.5:1       | **LULUS (5.70:1)** |
| On-Danger / Danger                 | `#FFFFFF` / `#DC2626`                                                       | ≥ 4.5:1       | **LULUS (4.83:1)** |
| Ink / Accent Badge (Sky Azure)     | `#0F172A` / `#38BDF8`                                                       | ≥ 4.5:1       | **LULUS (8.33:1)** |
| Zone Strong Non-Text / Background  | `#059669`, `#B45309`, `#C2410C`, `#DC2626`, `#0369A1`, `#0E7490`, `#475569` | ≥ 3.0:1       | **LULUS**          |

## 2. Mode Gelap (`[data-theme="dark"]` — KORA OLED Black × Electric Cyan × Violet)

| Pasangan (Foreground / Background) | Nilai Hex                                                                   | Batas WCAG AA                             | Status              |
| :--------------------------------- | :-------------------------------------------------------------------------- | :---------------------------------------- | :------------------ |
| Foreground / Background (OLED L0)  | `#EDEDED` / `#000000`                                                       | ≥ 4.5:1                                   | **LULUS (17.9:1)**  |
| Muted / Surface-2 (L2)             | `#94A3B8` / `#141419`                                                       | ≥ 4.5:1                                   | **LULUS (>6.5:1)**  |
| On-Primary / Primary (Cyan)        | `#060804` / `#00D1FF`                                                       | ≥ 4.5:1                                   | **LULUS (11.07:1)** |
| On-Secondary / Secondary (Violet)  | `#FFFFFF` / `#7C3AED`                                                       | ≥ 4.5:1                                   | **LULUS (5.70:1)**  |
| On-Danger / Danger                 | `#FFFFFF` / `#DC2626`                                                       | ≥ 4.5:1                                   | **LULUS (4.83:1)**  |
| Zone Colors / OLED Background      | `#10B981`, `#FBBF24`, `#FB923C`, `#FB7185`, `#00D1FF`, `#38BDF8`, `#94A3B8` | ≥ 3.0:1 (non-teks) & ≥ 4.5:1 (dengan Ink) | **LULUS**           |
