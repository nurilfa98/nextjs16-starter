# Onboarding Proyek Baru

Dijalankan **Claude** satu kali di terminal saat repo salinan starter pertama kali dibuka.
Hasil: model tenancy ditetapkan, identitas & warna diganti, `docs/BUSINESS-FLOW.md` (bila
perlu), `CLAUDE.md` ditulis ulang. File ini dihapus di langkah 7.

Prinsip: tanyakan, jangan menebak (yang belum jelas ditulis `TODO:`). Pertanyaan pilihan
pakai `AskUserQuestion`, cerita bebas lewat chat. Jangan menulis kode fitur selama
onboarding. Tunjukkan rencana dan minta persetujuan sebelum menjalankan skrip atau commit.

## 1. Cek

- Lewati bila sedang mengembangkan starter sendiri (aturan di blok onboarding `CLAUDE.md`).
- Bila `docs/BUSINESS-FLOW.md` sudah ada: diskusi pernah dimulai. Baca drafnya, ringkas
  posisi terakhir (baris `Posisi diskusi:` di bagian 9), lanjutkan langkah 3 dari sana.

## 2. Tiga pertanyaan awal (satu `AskUserQuestion`)

| Pertanyaan     | Opsi                                                                                                                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Model aplikasi | **Single tenant** (aplikasi kustom satu perusahaan; login langsung ke kotak menu) · **Multi tenant** (SaaS banyak usaha; Superadmin memilih usaha dulu, langganan per usaha sudah bawaan) |
| Cara mulai     | **Sudah tahu aplikasinya** (langkah 3A) · **Diskusi alur bisnis dari cerita klien** (langkah 3B)                                                                                          |
| Warna          | Rekomendasi dari bidang usaha ([BRAND-COLORS.md](./BRAND-COLORS.md) bagian 1-3) · Tetap navy                                                                                              |

Ragu soal model? Rekomendasikan **single** untuk satu klien; multi hanya bila dijual ke
banyak usaha. Multi tenant: tanyakan sebutan usaha di UI (`Toko`, `Klinik`, `Cabang`, ...)
untuk `TENANT_LABEL`.

## 3A. Mode cepat (satu pesan chat)

Tanyakan: nama & masalah yang diselesaikan, nama pemilik usaha (`COMPANY_NAME`), modul utama
(satu baris per modul beserta field pentingnya), dan proses yang punya status/persetujuan.
Turunkan usulan `PRODUCT_NAME`, `PRODUCT_TAGLINE`, `PRODUCT_DESCRIPTION`, `COOKIE_PREFIX`.

## 3B. Mode diskusi

Ajak klien bercerita satu kejadian nyata dari awal sampai akhir. Satu topik per giliran,
maksimal 3 pertanyaan pendek, minta contoh konkret, pakai istilah klien apa adanya. Ulangi
dengan kata sendiri tiap topik selesai dan tulis bertahap ke `docs/BUSINESS-FLOW.md`.
Hal yang hanya klien tahu: `TODO (tanya klien):`.

Topik (lewati yang tidak relevan): gambaran usaha · pelaku & perangkat · alur utama ·
cara kerja sekarang & masalahnya · uang (harga, DP, piutang, metode bayar) · stok ·
pengecualian (batal, retur, salah input) · laporan · prioritas Fase 1.

Hanya user yang menutup diskusi. Jeda ("lanjut besok") = simpan draf + baris
`Posisi diskusi:`. Saat ditutup: ringkasan satu layar, usulan Fase 1, dan tawarkan satu
pesan WhatsApp berisi semua `TODO (tanya klien):`.

## 4. `docs/BUSINESS-FLOW.md`

Buat bila ada proses berstatus, rumus, atau lebih dari satu role; aplikasi CRUD sederhana
cukup bagian 1-4. Kerangka:

```markdown
# Alur Bisnis: <Nama Aplikasi>

## 1. Ringkasan

- Tujuan · Model aplikasi (single/multi, sebutan usaha) · Masalah · Pemakai & perangkat · Di luar cakupan

## 2. Aktor & role

| Aktor     | Role (`users.role`) | Boleh melakukan                                           | Permission         |
| --------- | ------------------- | --------------------------------------------------------- | ------------------ |
| Developer | `SUPERADMIN`        | Semua, termasuk Error Log (multi: kelola usaha & tagihan) | semua              |
| Admin     | `ADMIN`             | Kelola pengguna, audit log, ...                           | `user:manage`, ... |

## 3. Glosarium

| Istilah klien | Identifier | Arti |

## 4. Modul & menu (sumber `specs/<modul>.json` untuk `pnpm gen:feature`)

| Modul     | Menu     | Dilihat oleh | Field utama                                          | Nomor dokumen       |
| --------- | -------- | ------------ | ---------------------------------------------------- | ------------------- |
| Penjualan | `/sales` | ADMIN, USER  | pelanggan (ref), total (rupiah), status (Draf/Lunas) | `JL`, reset bulanan |

## 5. Alur proses (pemicu, langkah, status & transisi, notifikasi)

## 6. Aturan bisnis (BR-01, BR-02, ... dirujuk di kode)

## 7. Laporan & output

## 8. Integrasi & layanan luar

## 9. Pertanyaan terbuka

## 10. Prioritas & fase
```

## 5. Terapkan

1. **Tenancy** (git bersih; database belum dimigrasi atau sudah dikosongkan user):
   `node scripts/setup-tenancy.mjs <single|multi> --dry-run`, lalu tanpa `--dry-run`.
   Multi: isi `TENANT_LABEL` di `src/lib/tenancy.ts`; harga paket, rekening, QRIS diisi
   lewat UI (Superadmin → Pengaturan).
2. `package.json` `name`; `src/lib/brand.ts` (nama, tagline, deskripsi, perusahaan, awalan
   cookie, tahun); daftar `FEATURES` di `src/features/auth/components/login-showcase.tsx`
   (3-4 manfaat utama untuk panel login).
3. `pnpm release:reset`.
4. Warna (bila dipilih): [BRAND-COLORS.md](./BRAND-COLORS.md) bagian 4, lalu `pnpm icons:generate`.
5. `README.md`: tulis ulang judul & paragraf pembuka saja. Jangan sentuh `.env*`.
6. Role tambahan (bila diminta): `roles.ts` + `permissions.ts` (array kosong + `TODO:`), `pnpm db:generate`.

## 6. Modul pertama

Modul Example dan Example Penjualan tetap ada sebagai acuan UI, lalu dihapus dengan
`pnpm remove:example` setelah modul asli disetujui ([GENERATOR.md](./GENERATOR.md) bagian terakhir). Untuk tiap modul data di BUSINESS-FLOW bagian 4,
susun `specs/<modul>.json` ([GENERATOR.md](./GENERATOR.md)), tunjukkan ke user, jalankan
`pnpm gen:feature` (modul master yang dirujuk lebih dulu). Lakukan setelah langkah 7 bila
user ingin langsung mulai.

## 7. Tulis ulang `CLAUDE.md` lalu bersihkan

1. Ganti paragraf pembuka `CLAUDE.md` dengan deskripsi aplikasi 1-2 kalimat. Tambahkan
   bagian **Konteks bisnis singkat** (3-5 butir: model aplikasi, role, modul utama, istilah
   kunci) dan rujukan `docs/BUSINESS-FLOW.md` bila dibuat. Bagian lain dibiarkan.
2. `node scripts/finish-onboarding.mjs --dry-run`, lalu tanpa `--dry-run` (menghapus file
   ini, BRAND-COLORS.md, blok onboarding, dan teks starter). Selesaikan `PERINGATAN:` manual.
3. `pnpm typecheck && pnpm lint`, tunjukkan ringkasan, tawarkan commit
   `chore: inisialisasi proyek <nama-aplikasi>`.
