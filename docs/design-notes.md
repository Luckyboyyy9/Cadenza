# Catatan Aksesibilitas Desain (WCAG 2.1 AA)

Berikut adalah hasil validasi rasio kontras pasangan warna di Cadenza:

| Elemen           | Latar Belakang (Mode Terang) | Teks / Latar           | Rasio   | Status    | Keputusan / Tindakan                     |
| :--------------- | :--------------------------- | :--------------------- | :------ | :-------- | :--------------------------------------- |
| Teks Utama       | Background (`#F7F3FF`)       | Ink (`#14102B`)        | 16.88:1 | **Lulus** | -                                        |
| Teks Muted       | Background / Surface         | Text Muted (`#5E5A78`) | 5.99:1  | **Lulus** | -                                        |
| Button Primary   | Volt (`#C6FF3D`)             | Ink (`#14102B`)        | 15.61:1 | **Lulus** | -                                        |
| Button Secondary | Violet (`#6A45FF`)           | White (`#FFFFFF`)      | 5.37:1  | **Lulus** | -                                        |
| Badge/Button     | Bubblegum (`#FF3D9A`)        | Ink (`#14102B`)        | 5.61:1  | **Lulus** | Putih gagal (3.29), gunakan Ink.         |
| Badge/Button     | Success (`#16A66B`)          | Ink (`#14102B`)        | 5.88:1  | **Lulus** | Putih gagal (3.13), gunakan Ink.         |
| Badge/Button     | Danger (`#D1203A` var baru)  | White (`#FFFFFF`)      | 5.28:1  | **Lulus** | Dipergelap dari `#E5344F` (4.25).        |
| Badge/Button     | Tangerine (`#F06A1A`)        | Ink (`#14102B`)        | 5.96:1  | **Lulus** | Putih gagal (3.10), gunakan Ink.         |
| Badge/Button     | Aqua (`#00B8C4`)             | Ink (`#14102B`)        | 7.60:1  | **Lulus** | Putih gagal (2.43), gunakan Ink.         |
| Badge/Button     | Warning (`#E0A100`)          | Ink (`#14102B`)        | 8.14:1  | **Lulus** | Putih gagal (2.27), gunakan Ink.         |
| Zone: Easy       | BG Terang (`#F7F3FF`)        | Strong (`#0E8F58`)     | 3.78:1  | **Lulus** | Pakai varian strong untuk ikon/non-teks. |
| Zone: Steady     | BG Terang (`#F7F3FF`)        | Strong (`#A67C00`)     | 3.49:1  | **Lulus** | Pakai varian strong untuk ikon/non-teks. |
| Zone: Tempo      | BG Terang (`#F7F3FF`)        | Strong (`#C85A0A`)     | 3.90:1  | **Lulus** | Pakai varian strong untuk ikon/non-teks. |
| Zone: Hard       | BG Terang (`#F7F3FF`)        | Strong (`#D9203F`)     | 4.54:1  | **Lulus** | Pakai varian strong untuk ikon/non-teks. |
| Zone: Strength   | BG Terang (`#F7F3FF`)        | Strong (`#6A45FF`)     | 4.92:1  | **Lulus** | Pakai varian strong untuk ikon/non-teks. |
| Zone: Mobility   | BG Terang (`#F7F3FF`)        | Strong (`#008C97`)     | 3.70:1  | **Lulus** | Pakai varian strong untuk ikon/non-teks. |
| Zone: Rest       | BG Terang (`#F7F3FF`)        | Strong (`#6E6B88`)     | 4.66:1  | **Lulus** | Pakai varian strong untuk ikon/non-teks. |
| Aqua Non-teks    | BG Terang (`#F7F3FF`)        | Strong (`#007A82`)     | 4.68:1  | **Lulus** | Varian strong khusus non-teks.           |
| Warning Non-teks | BG Terang (`#F7F3FF`)        | Strong (`#996B00`)     | 4.31:1  | **Lulus** | Varian strong khusus non-teks.           |

| Elemen           | Latar Belakang (Mode Gelap) | Teks / Latar           | Rasio   | Status    | Keputusan / Tindakan                       |
| :--------------- | :-------------------------- | :--------------------- | :------ | :-------- | :----------------------------------------- |
| Teks Utama       | Background (`#0B0B12`)      | Teks (`#F5F3FF`)       | 17.88:1 | **Lulus** | -                                          |
| Teks Muted       | Background / Surface        | Text Muted (`#A6A3BD`) | 8.03:1  | **Lulus** | -                                          |
| Button Primary   | Volt (`#C6FF3D`)            | Ink (`#10130A`)        | 15.87:1 | **Lulus** | -                                          |
| Button Secondary | Violet (`#7654FF` var baru) | White (`#FFFFFF`)      | 4.68:1  | **Lulus** | `#7B5CFF` gagal (4.36), gunakan `#7654FF`. |
| Warning          | Warning (`#FFC940`)         | Ink (`#14102B`)        | 12.01:1 | **Lulus** | Selalu pakai Ink di Warning.               |
| Zone: Easy       | Midnight (`#0B0B12`)        | Normal (`#3DDC97`)     | 11.10:1 | **Lulus** | Warna dasar lulus (>3.0).                  |
| Zone: Steady     | Midnight (`#0B0B12`)        | Normal (`#FFC940`)     | 12.78:1 | **Lulus** | Warna dasar lulus (>3.0).                  |
| Zone: Tempo      | Midnight (`#0B0B12`)        | Normal (`#FF8A3D`)     | 8.36:1  | **Lulus** | Warna dasar lulus (>3.0).                  |
| Zone: Hard       | Midnight (`#0B0B12`)        | Normal (`#FF5470`)     | 6.31:1  | **Lulus** | Warna dasar lulus (>3.0).                  |
