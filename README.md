# Next.js 16 Starter

Template awal web app (PWA) berbasis Next.js 16, siap dipakai untuk proyek baru:
login & sesi perangkat, RBAC satu-role (Superadmin tersembunyi, Admin, User), kelola pengguna
(aktif/nonaktif), modul **Example** sebagai acuan pola CRUD (cari, filter, pagination, nomor
dokumen otomatis, nonaktifkan, hapus permanen yang aman) dan **Example Penjualan** sebagai acuan
transaksi (baris barang, total, status Draf → Final → Batal), audit log, error log, notifikasi in-app, dan layout PWA tanpa sidebar
(header + kotak ikon menu). Mode single tenant (aplikasi kustom) atau multi tenant (SaaS).

Cukup clone repo ini, ganti identitas, lalu mulai membuat fitur.

## Alur kerja: dari cerita klien sampai aplikasi jalan

<!-- [onboarding:start] -->

1. **Onboarding di terminal dengan Claude.** Jalankan `claude`: pilih single/multi tenant dan
   warna, diskusikan alur bisnis klien menjadi `docs/BUSINESS-FLOW.md`, identitas diterapkan.

<!-- [onboarding:end] -->

2. **Modul data (CRUD) dengan generator.** Satu berkas JSON per modul di `specs/`, lalu
   `pnpm gen:feature specs/<modul>.json`: tabel, hak akses, audit, menu, daftar, form, dan
   halaman detail jadi dalam satu perintah ([docs/GENERATOR.md](docs/GENERATOR.md)).
3. **Aturan bisnis klien.** Waktu developer dipakai di sini: validasi khusus di
   `checkBusinessRules()`, alur status/persetujuan, transaksi, laporan.
4. **Rilis.** `pnpm typecheck && pnpm lint`, commit Conventional Commits, deploy (bagian Deploy).

## Teknologi

- Next.js 16 (App Router, Cache Components), React 19, TypeScript
- Tailwind CSS v4 + shadcn/ui (Base UI)
- PostgreSQL + Drizzle ORM
- iron-session (login berbasis cookie), zod (validasi)
- Resend (email), Fonnte (WhatsApp), Cloudflare R2 (file): semuanya opsional
- Husky + commitlint (Conventional Commits), release-please (changelog & versi otomatis)

<!-- [onboarding:start] -->

## Memulai proyek baru dari starter

Prasyarat: Node.js 22 (lihat `.nvmrc`), pnpm 9, dan database PostgreSQL.

> **Dengan Claude Code:** setelah repo disalin, jalankan `claude` di foldernya.
> Claude membaca `CLAUDE.md`, menanyakan **single tenant (aplikasi kustom satu
> perusahaan) atau multi tenant (layanan SaaS banyak perusahaan)**, lalu menawarkan
> dua mode: wawancara cepat (aplikasi apa, role, perlu `docs/BUSINESS-FLOW.md` atau tidak) atau **diskusi menyusun
> alur bisnis dari cerita operasional klien** sebelum development. Setelah itu ia
> mengganti identitas dan menulis ulang `CLAUDE.md` sehingga tidak lagi berstatus
> starter. Prosedurnya ada di
> [docs/ONBOARDING.md](docs/ONBOARDING.md). Langkah manual di bawah tetap berlaku
> bila tidak memakai Claude.

1. Clone repo, lalu ganti `name` di `package.json` dan jalankan:

   ```bash
   pnpm install
   pnpm release:reset        # versi → 0.1.0, CHANGELOG dikosongkan
   ```

<!-- [setup-tenancy:start] -->

2. Pilih model aplikasi ([docs/MULTI-TENANT.md](docs/MULTI-TENANT.md)): `single` untuk
   aplikasi kustom satu perusahaan, `multi` untuk layanan banyak perusahaan.
   Jalankan **sebelum** database dimigrasi, dengan git bersih:

   ```bash
   node scripts/setup-tenancy.mjs single   # atau: multi (tambah --dry-run untuk melihat rencana)
   ```

<!-- [setup-tenancy:end] -->

3. Ganti identitas di `src/lib/brand.ts` (nama produk, tagline, awalan cookie),
   logo di `src/components/layout/logo-mark.tsx` dan `src/app/icon.svg`, serta warna
   (rekomendasi per bidang usaha: [docs/BRAND-COLORS.md](docs/BRAND-COLORS.md)), lalu:

   ```bash
   pnpm icons:generate
   ```

4. Salin `.env.example` menjadi `.env`, isi minimal `DATABASE_URL` dan
   `SESSION_SECRET` (cara generate ada di file tersebut).

5. Buat tabel dan akun developer pertama:

   ```bash
   pnpm db:migrate
   pnpm db:create-superadmin dev@example.com passwordRahasia "Nama Anda"
   ```

6. Jalankan aplikasi, lalu buka [http://localhost:3000](http://localhost:3000):

   ```bash
   pnpm dev
   ```

<!-- [onboarding:end] -->
<!-- [after-onboarding:start]
## Menjalankan proyek

Prasyarat: Node.js 22 (lihat `.nvmrc`), pnpm 9, dan database PostgreSQL.

1. `pnpm install`
2. Salin `.env.example` menjadi `.env`, isi minimal `DATABASE_URL` dan
   `SESSION_SECRET` (cara generate ada di file tersebut).
3. Buat tabel dan akun developer pertama:

   ```bash
   pnpm db:migrate
   pnpm db:create-superadmin dev@example.com passwordRahasia "Nama Anda"
   ```

4. Jalankan aplikasi, lalu buka [http://localhost:3000](http://localhost:3000):

   ```bash
   pnpm dev
   ```
[after-onboarding:end] -->

Saat development, layanan luar boleh dikosongkan:

| Bila kosong                     | Yang terjadi                                                               |
| ------------------------------- | -------------------------------------------------------------------------- |
| `RESEND_API_KEY` / `EMAIL_FROM` | Isi email (termasuk password sementara) dicetak di terminal `pnpm dev`.    |
| `FONNTE_TOKEN`                  | Pesan WhatsApp dicetak di terminal dengan awalan `[whatsapp:dev]`.         |
| `R2_*`                          | File disimpan di folder `.storage/` (tidak ikut git).                      |
| `CRON_SECRET`                   | Endpoint pembersihan harian menolak semua request. Isi bila ingin menguji. |

Uji pembersihan harian (hapus notifikasi, error log, dan riwayat perangkat lama) secara manual:

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/cleanup
```

## Perintah

| Perintah                              | Fungsi                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                            | Server development                                                                                                        |
| `pnpm build` / `pnpm start`           | Build & jalankan versi production                                                                                         |
| `pnpm typecheck`                      | Cek tipe TypeScript                                                                                                       |
| `pnpm lint`                           | Cek kode dengan ESLint                                                                                                    |
| `pnpm db:generate`                    | Buat file migration baru setelah mengubah `src/lib/db/schema.ts`                                                          |
| `pnpm db:migrate`                     | Jalankan migration ke database                                                                                            |
| `pnpm db:create-superadmin`           | Buat akun Superadmin (developer, tersembunyi)                                                                             |
| `pnpm gen:feature <spec.json>`        | Buat modul CRUD lengkap dari spesifikasi JSON ([docs/GENERATOR.md](docs/GENERATOR.md))                                    |
| `pnpm remove:example --acuan <modul>` | Hapus modul Example setelah modul asli menjadi acuan ([docs/GENERATOR.md](docs/GENERATOR.md) bagian 4) <!-- [example] --> |
| `pnpm icons:generate`                 | Buat ulang ikon PWA dari `src/app/icon.svg`                                                                               |
| `pnpm release:reset`                  | Kembalikan versi & changelog ke awal                                                                                      |

## Dokumentasi

- [docs/CONVENTIONS.md](docs/CONVENTIONS.md): standar penamaan, database & penghapusan, komponen reusable, layout PWA, commit & rilis.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): struktur folder, alur data, dan keamanan.
- [docs/GENERATOR.md](docs/GENERATOR.md): membuat modul CRUD dari spesifikasi JSON (`pnpm gen:feature`).
- [docs/MULTI-TENANT.md](docs/MULTI-TENANT.md): single vs multi tenant, cara isolasi data, dan cara menetapkan model. <!-- [multi-tenant] -->
- [docs/BRAND-COLORS.md](docs/BRAND-COLORS.md): rekomendasi warna aplikasi per bidang usaha (dihapus setelah onboarding). <!-- [onboarding] -->
- [docs/ONBOARDING.md](docs/ONBOARDING.md): prosedur inisialisasi proyek baru oleh Claude (dihapus setelah selesai). <!-- [onboarding] -->
- [database/README.md](database/README.md): cara mengubah struktur database dan riwayat migration.
- [CLAUDE.md](CLAUDE.md): ringkasan aturan untuk Claude Code.

Proyek ini memakai Next.js 16 yang punya perubahan besar dibanding versi
sebelumnya. Rujukan utama adalah dokumentasi versi terpasang di
`node_modules/next/dist/docs/` (lihat `AGENTS.md`).

## Commit, versi, dan changelog

Commit memakai Conventional Commits (`feat(users): tambah filter role`);
hook Husky menolak format yang salah. Versi dan `CHANGELOG.md` dibuat otomatis
oleh release-please lewat Release PR di GitHub, jadi commit/push yang sering
tidak menaikkan versi. Detail di
[docs/CONVENTIONS.md](docs/CONVENTIONS.md#8-commit--rilis).

## Deploy

Config `vercel.json` memakai region `sin1` (Singapura) dan menjadwalkan
`/api/cron/cleanup` setiap hari pukul 02.00 WIB; ubah sesuai kebutuhan. Hosting
lain memanggil URL itu dengan crontab (contoh di `.env.example`). Isi semua environment variable dari `.env.example` di hosting, jalankan
`pnpm db:migrate` ke database production, lalu `pnpm db:create-superadmin`.
