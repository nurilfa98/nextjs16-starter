# Panduan untuk Claude

<!-- BEGIN:starter-onboarding -->

## ⚠️ Proyek belum diinisialisasi (masih template starter)

Sebelum mengerjakan permintaan lain, jalankan [docs/ONBOARDING.md](docs/ONBOARDING.md)
(semuanya lewat terminal). Bila `docs/BUSINESS-FLOW.md` sudah ada tetapi blok ini masih
ada, diskusi belum selesai: lanjutkan, jangan mulai dari awal.

Lewati bila `git remote get-url origin` mengarah ke `nurilfa98/nextjs16-starter` **dan**
`name` di `package.json` masih `nextjs16-starter` (sedang mengembangkan starter-nya),
atau bila user meminta melewatinya.
<!-- END:starter-onboarding -->

Starter template web app Next.js 16 (App Router, React 19, TypeScript, Tailwind v4,
shadcn/ui Base UI, PostgreSQL + Drizzle, iron-session, zod).

## Cara kerja hemat konteks

- **Jangan membaca semua dokumen di awal.** Aturan inti ada di file ini. Buka dokumen hanya
  saat menyentuh areanya:
  - modul CRUD baru → [docs/GENERATOR.md](docs/GENERATOR.md)
  - penamaan, database, komponen, commit → [docs/CONVENTIONS.md](docs/CONVENTIONS.md) (bagian yang relevan saja)
  - alur data, keamanan, cache → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
  - kode bertanda `[multi-tenant]` → [docs/MULTI-TENANT.md](docs/MULTI-TENANT.md)

<!-- [example:start] -->

- **Contoh acuan** (tiru polanya, jangan menjelajah folder lain):
  - Data master/CRUD = modul Example (`src/features/examples`, `src/app/(app)/examples`): daftar dengan
    cari/filter/pagination 10-25-50-100, badge status, form tambah/ubah, nonaktifkan/aktifkan, hapus
    permanen, nomor dokumen otomatis, kartu Riwayat, audit log.
  - Transaksi dengan baris barang = Example Penjualan (`src/features/example-sales`,
    `src/app/(app)/example-sales`): filter bulan, baris barang + total, status Draf → Final → Batal.
  - Setelah modul asli menggantikan perannya: `pnpm remove:example --acuan <modul>` (tanya user dulu).

<!-- [example:end] -->

- Next.js 16 berbeda dari versi lama. Untuk API yang belum ada contohnya di repo, baca
  dokumen terkait di `node_modules/next/dist/docs/` (lihat `AGENTS.md`).

## Aturan inti

- Identifier Inggris (`camelCase`, `PascalCase`, `UPPER_SNAKE_CASE`), file & folder
  `kebab-case`; komentar dan teks UI bahasa Indonesia. Indentasi 2 spasi, LF.
- Tabel `snake_case` jamak, FK `<tabel_tunggal>_id` dengan `onDelete: "restrict"`, index
  `idx_<tabel>_<kolom>`. Tabel bisnis memakai `auditColumns()`.
- **Tanpa soft delete.** Hapus = hapus permanen; data yang masih dipakai tabel lain ditolak
  database → `referencingTable()` + `inUseResult()`. Data master yang sudah dipakai:
  Nonaktifkan (`is_active`). Transaksi final: status Batal. Pengguna dan usaha tidak dihapus,
  hanya dinonaktifkan; nama pengguna di riwayat pakai `<UserName>` (tanda nonaktif).
- Satu user = satu role (`users.role`): `SUPERADMIN` (developer, satu akun, tersembunyi dari
  daftar pengguna dan audit log, satu-satunya yang melihat Error Log), `ADMIN`, `USER`.
  Hak akses hanya di `lib/auth/permissions.ts`; kode memanggil `can()` / `requirePermission()`.
- **Modul CRUD baru = generator**: tulis `specs/<nama>.json`, jalankan
  `pnpm gen:feature specs/<nama>.json`, lalu isi aturan bisnis di `checkBusinessRules()`.
  Di repo starter: `--mode starter`. Fitur non-CRUD (status bertahap, header-detail,
  laporan) ditulis manual dengan pola yang sama.
- Server Action: zod → `verifySession`/`can` → cek kepemilikan → transaksi + `logAudit` →
  `revalidatePath` → `ActionResult`. Pakai `lib/action-helpers.ts`, `lib/validation.ts`,
  `lib/document-number.ts` (nomor `PREFIX-2026-12-0001` / `PREFIX-2026-0001`).
- UI hanya komponen shadcn/ui + komponen global di `src/components` (DataTable, OptionSelect, SearchSelect,
  DatePicker, NumberInput, RupiahInput, PhoneInput, ...). Tanpa sidebar: menu baru hanya
  lewat `components/layout/nav-config.ts`.
- Tombol bawah form lewat `components/form-buttons.tsx`: `<FormActions>` berisi `ButtonCancel`
  (selalu secondary) lalu tombol simpan (selalu brand). Master/pengguna:
  Batal | Simpan. Transaksi: Batal | Simpan draf | Finalkan.
- Query fitur tidak di-cache (tanpa `'use cache'`). Jangan menambah refresh otomatis saat
  Back/Forward tanpa diminta.
- Commit: Conventional Commits, `tipe(scope): deskripsi bahasa Indonesia`.
- Sebelum menyatakan selesai: `pnpm typecheck` dan `pnpm lint` lolos.
- **Jangan membaca atau menyunting `CHANGELOG.md`** (dibuat release-please).
