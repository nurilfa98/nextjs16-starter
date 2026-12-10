# Rekomendasi Warna per Bidang Usaha

Dipakai Claude saat onboarding ([ONBOARDING.md](./ONBOARDING.md), langkah 6) untuk
mengusulkan warna aplikasi yang **cocok dengan filosofi bisnis klien**, bukan
sekadar warna bawaan (navy + amber). Bisa juga dipakai manual: pilih kategori, pilih
hue, lalu ikuti bagian 4.

Hanya **satu warna aksen** (`--brand`) yang diganti. Warna netral (slate), status
(hijau/kuning/merah di `tone-badge.tsx`), dan tombol utama gelap (`--primary`)
sengaja tetap, supaya arti warna di seluruh aplikasi konsisten.

## 1. Rekomendasi per kategori

Setiap kategori punya **utama** dan **alternatif**. Usulkan keduanya ke user dengan
alasan yang dikaitkan ke usaha klien (bukan menyalin kolom "Filosofi" mentah-mentah).

| Kategori usaha                                      | Utama           | Alternatif | Filosofi                                                                                                               |
| --------------------------------------------------- | --------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| Kuliner & F&B (warung, resto, katering, kafe)       | `orange`        | `amber`    | Hangat, ramah, membangkitkan selera. Oranye dikenal dekat dengan makanan dan keramaian.                                |
| Ritel & dagang (toko, grosir, distributor)          | `sky`           | `orange`   | Terbuka, bersih, mudah dipercaya, nyaman dipakai seharian di kasir. Alternatif oranye bila ingin kesan "ramai, promo". |
| Keuangan, koperasi, simpan pinjam, akuntansi        | `blue`          | `indigo`   | Kepercayaan, stabil, serius. Biru adalah warna paling lazim untuk urusan uang.                                         |
| Kesehatan (klinik, apotek, lab, dokter hewan)       | `teal`          | `cyan`     | Bersih, tenang, higienis; kesan perawatan tanpa menakutkan (hindari merah, yang berarti bahaya).                       |
| Kecantikan, salon, fashion, gaya hidup              | `pink`          | `violet`   | Ekspresif, lembut, personal; dekat dengan citra kecantikan dan kreativitas.                                            |
| Pertanian, peternakan, perkebunan, perikanan        | `green`         | `lime`     | Alam, tumbuh, segar. Alternatif lime memberi kesan lebih muda dan modern.                                              |
| Pendidikan, pelatihan, bimbel                       | `violet`        | `indigo`   | Pengetahuan, kreativitas, kebijaksanaan; terasa akademis tanpa kaku.                                                   |
| Logistik, transportasi, ekspedisi                   | `cyan`          | `sky`      | Gerak, kecepatan, jalur (udara/laut), efisien; segar dan teknis.                                                       |
| Konstruksi, properti, bengkel, manufaktur           | `amber`         | `orange`   | Kokoh, kerja lapangan, kewaspadaan (warna rompi proyek dan rambu).                                                     |
| Sosial, keagamaan, nirlaba (yayasan, masjid, zakat) | `emerald`       | `teal`     | Damai, berkah, kepedulian, pertumbuhan yang tenang.                                                                    |
| Jasa profesional, konsultan, korporat/umum          | `navy` (bawaan) | `indigo`   | Profesional, modern, tepercaya; tidak mengikat ke bidang tertentu.                                                     |

Catatan memilih:

- **Hindari merah dan rose sebagai warna brand.** Keduanya sudah berarti
  "bahaya/hapus" (`--destructive`, badge `danger`), sehingga tombol utama berwarna
  merah terasa seperti peringatan. Untuk usaha yang identik merah (mis. kuliner),
  pakai oranye.
- **Amber** berarti "perlu perhatian" di badge status. Memakainya sebagai brand
  tetap boleh (mis. konstruksi), tetapi jangan bersamaan dengan banyak badge kuning
  di satu layar tanpa ikon/teks pembeda.
- **Emerald/green** sama dengan badge "Aktif/Selesai". Wajar untuk usaha pertanian
  atau sosial; badge selalu punya teks, jadi tidak ambigu.
- Bila klien **sudah punya warna merek** (logo, spanduk), pakai itu dan cocokkan
  ke hue terdekat di tabel bagian 2. Warna merek yang terlalu terang (kuning,
  lime muda) harus digelapkan sampai kontras teks putihnya ≥ 4.5:1.
- Bila kategorinya tidak ada di tabel, tanyakan **tiga kata** yang ingin
  dirasakan pelanggan klien, lalu pilih hue dari filosofi di tabel yang paling
  dekat. Jangan mengarang hue di luar tabel bagian 2 tanpa menghitung kontras.

## 2. Nilai per hue (sudah diuji kontras)

Nilai berasal dari palet Tailwind v4 (oklch). Shade terang dipilih yang **terendah**
dengan kontras teks putih di atasnya **≥ 4.5:1** _dan_ kontras terhadap latar
(`slate-50`) **≥ 4.5:1**, agar tombol, ikon, dan teks brand terbaca. Mode gelap
memakai shade 400 dengan teks `slate-950`. Angka dalam kurung = rasio kontras.

| Hue     | Shade terang | `--brand` terang (teks putih)        | `--brand` gelap (teks slate-950)      | `--chart-2` terang / gelap                                  | Gradien logo (500 → 800) |
| ------- | ------------ | ------------------------------------ | ------------------------------------- | ----------------------------------------------------------- | ------------------------ |
| orange  | 700          | `oklch(55.3% 0.195 38.402)` (5.2:1)  | `oklch(75% 0.183 55.934)` (8.5:1)     | `oklch(75% 0.183 55.934)` / `oklch(83.7% 0.128 66.29)`      | `#ff6900` → `#9f2d00`    |
| amber   | 700          | `oklch(55.5% 0.163 48.998)` (5.1:1)  | `oklch(82.8% 0.189 84.429)` (11.7:1)  | `oklch(82.8% 0.189 84.429)` / `oklch(87.9% 0.169 91.605)`   | `#fe9a00` → `#973c00`    |
| sky     | 700          | `oklch(50% 0.134 242.749)` (5.9:1)   | `oklch(74.6% 0.16 232.661)` (9.2:1)   | `oklch(74.6% 0.16 232.661)` / `oklch(82.8% 0.111 230.318)`  | `#00a6f4` → `#00598a`    |
| cyan    | 700          | `oklch(52% 0.105 223.128)` (5.3:1)   | `oklch(78.9% 0.154 211.53)` (11.1:1)  | `oklch(78.9% 0.154 211.53)` / `oklch(86.5% 0.127 207.078)`  | `#00b8db` → `#005f78`    |
| blue    | 600          | `oklch(54.6% 0.245 262.881)` (5.3:1) | `oklch(70.7% 0.165 254.624)` (7.6:1)  | `oklch(70.7% 0.165 254.624)` / `oklch(80.9% 0.105 251.813)` | `#2b7fff` → `#193cb8`    |
| indigo  | 600          | `oklch(51.1% 0.262 276.966)` (6.4:1) | `oklch(67.3% 0.182 276.935)` (6.5:1)  | `oklch(67.3% 0.182 276.935)` / `oklch(78.5% 0.115 274.713)` | `#615fff` → `#372aac`    |
| teal    | 700          | `oklch(51.1% 0.096 186.391)` (5.4:1) | `oklch(77.7% 0.152 181.912)` (10.8:1) | `oklch(77.7% 0.152 181.912)` / `oklch(85.5% 0.138 181.071)` | `#00bba7` → `#005f5a`    |
| emerald | 700          | `oklch(50.8% 0.118 165.612)` (5.4:1) | `oklch(76.5% 0.177 163.223)` (10.4:1) | `oklch(76.5% 0.177 163.223)` / `oklch(84.5% 0.143 164.978)` | `#00bc7d` → `#006045`    |
| green   | 700          | `oklch(52.7% 0.154 150.069)` (4.9:1) | `oklch(79.2% 0.209 151.711)` (11.4:1) | `oklch(79.2% 0.209 151.711)` / `oklch(87.1% 0.15 154.449)`  | `#00c950` → `#016630`    |
| lime    | 700          | `oklch(53.2% 0.157 131.589)` (5.0:1) | `oklch(84.1% 0.238 128.85)` (13.1:1)  | `oklch(84.1% 0.238 128.85)` / `oklch(89.7% 0.196 126.665)`  | `#7ccf00` → `#3c6300`    |
| violet  | 600          | `oklch(54.1% 0.281 293.009)` (5.9:1) | `oklch(70.2% 0.183 293.541)` (7.1:1)  | `oklch(70.2% 0.183 293.541)` / `oklch(81.1% 0.111 293.571)` | `#8e51ff` → `#5d0ec0`    |
| pink    | 700          | `oklch(52.5% 0.223 3.958)` (5.9:1)   | `oklch(71.8% 0.202 349.761)` (7.3:1)  | `oklch(71.8% 0.202 349.761)` / `oklch(82.3% 0.12 346.018)`  | `#f6339a` → `#a3004c`    |

**Bawaan (navy + amber)**, di luar palet Tailwind: terang `#0b2545` dengan teks putih
(15:1), gelap amber `#f5a623` dengan teks navy `#0b2545` (7.5:1), gradien logo
`#1f4c80` → `#0b2545`. Tingkatan `navy-50` sampai `navy-950` ada di `globals.css`.

Teks di atas brand: `--brand-foreground` = `oklch(1 0 0)` (putih) di mode terang,
`oklch(12.9% 0.042 264.695)` (slate-950) di mode gelap, sama untuk semua hue di tabel.

## 3. Cara mengusulkan ke user

1. Tanyakan/ambil dari cerita klien: **bidang usaha** dan **kesan yang diinginkan**
   (opsional: apakah sudah punya warna merek).
2. Cocokkan ke baris tabel bagian 1. Sampaikan **dua opsi** (utama + alternatif)
   dalam satu kalimat tiap opsi yang menyebut usaha klien, contoh: _"Oranye: hangat
   dan membangkitkan selera, cocok untuk warung makan Pak Budi."_
3. Sebut juga opsi **"tetap navy bawaan"** bila user ingin menunda.
4. Setelah user memilih, terapkan bagian 4. Jangan mengubah warna tanpa persetujuan.

## 4. Menerapkan hue yang dipilih

Ganti `<hue>` dan nilainya dengan baris hue di bagian 2.

1. **`src/app/globals.css`**, blok `:root` (terang):
   `--brand` = nilai terang, `--brand-foreground: oklch(1 0 0)`,
   `--ring` = nilai terang, `--chart-1` = nilai terang, `--chart-2` = nilai
   `--chart-2` terang. Blok `.dark`: `--brand` = nilai gelap,
   `--brand-foreground: oklch(12.9% 0.042 264.695)`, `--ring` = nilai gelap,
   `--chart-1` = nilai gelap, `--chart-2` = nilai `--chart-2` gelap.
   Perbarui juga komentar `/* navy-900 */` dan `/* amber */` di baris itu dan keterangan palet
   di atas `:root` (nama hue dan shade). Jangan mengubah variabel lain.
2. **Gradien logo**: ganti dua `stop-color` (`#1f4c80` dan `#0b2545`) di
   `src/app/icon.svg` dan dua `stopColor` yang sama di
   `src/components/layout/logo-mark.tsx` dengan pasangan "Gradien logo" hue itu
   (keduanya harus sama), lalu jalankan `pnpm icons:generate`.
3. **Halaman login**: di `src/app/(login)/login/page.tsx` dan
   `src/features/auth/components/login-showcase.tsx`, ganti kelas Tailwind
   `navy-` menjadi `<hue>-` (angka shade tidak diubah). Komentar yang menyebut
   "navy" ikut disesuaikan. Tombol email di `src/features/users/emails.ts`:
   ganti `#0b2545` dengan warna kedua gradien logo hue itu.
4. **Tetap**: `--brand-accent` (amber, aksen kecil di login), `tone-badge.tsx` (arti status), `welcome-card.tsx` (palet sapaan
   per waktu hari, bukan warna brand), `manifest.ts` dan `viewport.themeColor`
   (mengikuti latar slate, bukan brand).
5. Verifikasi: `pnpm typecheck` dan `pnpm lint`, lalu minta user melihat halaman
   login, kotak menu, satu halaman daftar, dan mode gelap.
