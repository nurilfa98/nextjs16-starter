# Generator Modul CRUD (`pnpm gen:feature`)

Sebagian besar modul aplikasi bisnis berbentuk sama: daftar + cari + filter, tambah,
ubah, nonaktifkan (data master), hapus permanen yang aman, hak akses, dan audit log. Generator membuat
semua itu dari satu berkas spesifikasi JSON, mengikuti [CONVENTIONS.md](./CONVENTIONS.md)
dan [ARCHITECTURE.md](./ARCHITECTURE.md), sehingga waktu developer dipakai untuk
**aturan bisnis klien**, bukan menyalin pola.

```bash
pnpm gen:feature --example > specs/products.json   # contoh spesifikasi, lalu sunting
pnpm gen:feature specs/products.json --dry-run      # lihat berkas yang akan dibuat/diubah
pnpm gen:feature specs/products.json                # buat modul + migration
pnpm db:migrate && pnpm typecheck && pnpm lint
```

<!-- [example:start] -->

Contoh lengkap yang sudah jadi: `specs/examples.json` → modul **Example** (menu Example).
Buka halamannya untuk melihat hasil generator sebelum menulis spesifikasi sendiri. Transaksi
dengan baris barang ditulis manual dengan pola **Example Penjualan** (`src/features/example-sales`).

<!-- [example:end] -->

Jalankan dengan working tree git yang bersih: hasilnya mudah ditinjau (`git diff`) atau
dibatalkan. Simpan berkas spesifikasi di `specs/` sebagai catatan; generator tidak
menimpa modul yang sudah ada (perubahan berikutnya ditulis manual di kodenya).

> Windows PowerShell 5.1: `>` menulis UTF-16. Generator tetap bisa membacanya, tetapi
> berkas lebih rapi bila dibuat dari editor atau `pnpm gen:feature --example | Out-File -Encoding utf8 specs/products.json`.

## 1. Hasilnya

| Lokasi                                                | Isi                                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/lib/db/schema.ts`                                | Tabel baru: `auditColumns()`, `tenantColumn()` bila multi tenant, `is_active` bila `activeToggle`, unique index, FK `RESTRICT` + index, CHECK enum.                |
| `src/lib/auth/permissions.ts`                         | `<entitas>:view` dan `<entitas>:manage`; ADMIN dapat keduanya, USER sesuai `userAccess`.                                                                           |
| `src/lib/audit.ts`, `src/features/audit/constants.ts` | Aksi `<ENTITAS>_CREATED/UPDATED/DELETED` (+ `ACTIVATED/DEACTIVATED`) + label & kategori di halaman Audit Log.                                                      |
| `src/components/layout/nav-config.ts`                 | Kartu menu (ikon, judul, deskripsi, kata kunci) + label breadcrumb.                                                                                                |
| `src/lib/db/table-labels.ts`                          | Sebutan tabel untuk pesan "masih dipakai di data ..." saat hapus ditolak FK.                                                                                       |
| `src/features/<nama>/`                                | `constants.ts` (bila ada enum), `schemas.ts`, `queries.ts`, `actions.ts`, `components/` (tabel + kartu HP, form tambah/ubah, tombol hapus permanen & nonaktifkan). |
| `src/app/(app)/<nama>/`                               | `page.tsx` (daftar, filter enum/status aktif), `new/page.tsx`, `[id]/page.tsx` (detail baca saja / ubah / Riwayat / nonaktifkan / hapus).                          |
| `database/migrations/`                                | Migration baru (`drizzle-kit generate`, tanpa koneksi database). Lewati dengan `--no-migration`.                                                                   |

Generator menyisipkan baris di atas penanda `// [gen:...]` di berkas bersama. Jangan
menghapus penanda itu; bila terhapus, generator berhenti dengan pesan jelas.

Mode tenancy dibaca otomatis (multi tenant: `requireTenant()`, `tenantScope()` di setiap
query, rujukan dicek satu usaha). Di repo starter (`scripts/setup-tenancy.mjs` masih ada)
wajib `--mode`:

- `--mode starter`: modul menjadi bagian starter. Versi single dan multi disusun lalu
  digabung dengan penanda `[multi-tenant]` / `[single-tenant]`, sehingga `setup-tenancy`
  tetap bisa memilih salah satunya.
- `--mode single|multi`: hanya untuk menguji satu mode; jangan di-commit ke starter.

## 2. Spesifikasi

```json
{
  "name": "products",
  "singular": "product",
  "label": "Produk",
  "description": "Daftar produk & harga jual",
  "icon": "PackageIcon",
  "keywords": ["barang", "harga", "stok"],
  "userAccess": "view",
  "documentNumber": { "prefix": "PRD", "reset": "yearly" },
  "fields": [
    { "name": "name", "label": "Nama", "type": "text", "required": true, "max": 100 },
    { "name": "code", "label": "Kode", "type": "text", "unique": true, "max": 30 },
    { "name": "categoryId", "label": "Kategori", "type": "ref", "references": "categories", "required": true },
    {
      "name": "status",
      "label": "Status",
      "type": "enum",
      "required": true,
      "options": { "ACTIVE": "Aktif", "ARCHIVED": "Arsip" }
    },
    { "name": "price", "label": "Harga jual", "type": "money", "required": true },
    { "name": "stock", "label": "Stok", "type": "integer" },
    { "name": "expiryDate", "label": "Kedaluwarsa", "type": "date", "list": false },
    { "name": "isAvailable", "label": "Tersedia untuk dijual", "type": "boolean" },
    { "name": "notes", "label": "Catatan", "type": "textarea" }
  ]
}
```

| Kunci            | Wajib | Arti                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`           | ya    | kebab-case jamak bahasa Inggris: nama tabel (`purchase_orders`), URL (`/purchase-orders`), dan folder.                                                                                                                                                                                                                                                                                       |
| `singular`       | tidak | Bentuk tunggal (`product`); ditebak dari `name`, isi bila salah (mis. `staff`). Dipakai untuk permission `product:view` dan aksi audit `PRODUCT_CREATED`.                                                                                                                                                                                                                                    |
| `label`          | ya    | Sebutan di UI (bahasa Indonesia), mis. `Produk`, `Pesanan Pembelian`.                                                                                                                                                                                                                                                                                                                        |
| `description`    | ya    | Deskripsi kartu menu, maks. ±35 karakter.                                                                                                                                                                                                                                                                                                                                                    |
| `icon`           | tidak | Nama ikon [lucide](https://lucide.dev/icons) berakhiran `Icon` (bawaan `FileTextIcon`).                                                                                                                                                                                                                                                                                                      |
| `keywords`       | tidak | Kata lain untuk pencarian menu.                                                                                                                                                                                                                                                                                                                                                              |
| `userAccess`     | tidak | Hak role `USER`: `none`, `view` (bawaan), atau `manage`. ADMIN selalu `manage`.                                                                                                                                                                                                                                                                                                              |
| `documentNumber` | tidak | Nomor dokumen otomatis `{ "prefix": "INV", "reset": "monthly" atau "yearly", "label": "Nomor" }` → `INV-2026-12-0001` (reset bulanan) atau `INV-2026-0001` (reset tahunan), per usaha di mode multi. Kolom `number` diisi saat simpan (`lib/document-number.ts`, satu transaksi: tanpa nomor kembar/lompat), tidak ada di form, tampil sebagai kolom pertama; daftar diurutkan terbaru dulu. |
| `activeToggle`   | tidak | `true` untuk data master (produk, pelanggan): kolom `is_active`, tombol Nonaktifkan/Aktifkan, filter "Status aktif". Data nonaktif tidak muncul di pilihan `ref` modul lain (kecuali nilai yang sudah tersimpan).                                                                                                                                                                            |
| `fields`         | ya    | Daftar field; **field `text` pertama menjadi judul data** (wajib diisi, link di tabel).                                                                                                                                                                                                                                                                                                      |

### Field

| Kunci      | Arti                                                                                    |
| ---------- | --------------------------------------------------------------------------------------- |
| `name`     | camelCase Inggris. Kolom database otomatis snake_case (`unitPrice` → `unit_price`).     |
| `label`    | Label form & kolom tabel. Field wajib otomatis bertanda * merah.                        |
| `type`     | Lihat tabel di bawah.                                                                   |
| `required` | Wajib diisi (`NOT NULL`).                                                               |
| `unique`   | Unik (unique index; per usaha di mode multi). Hanya `text`, `email`, `phone`.           |
| `max`      | Panjang maksimal teks (bawaan: text 100, textarea 500).                                 |
| `min`      | Nilai minimal `integer` (bawaan 0).                                                     |
| `list`     | Tampil di tabel daftar (bawaan: ya, kecuali `textarea`). Maksimal 4 kolom selain judul. |

| `type`     | Kolom                    | Input                                | Aturan nama                                                                                                                                                                          |
| ---------- | ------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `text`     | `varchar`                | `TextField`                          |                                                                                                                                                                                      |
| `textarea` | `varchar(500)`           | `Textarea`                           |                                                                                                                                                                                      |
| `email`    | `varchar(100)`           | `TextField type=email` (huruf kecil) |                                                                                                                                                                                      |
| `phone`    | `varchar(20)`            | `PhoneInput` (disimpan `62...`)      |                                                                                                                                                                                      |
| `integer`  | `integer`                | `NumberInput` (titik ribuan)         |                                                                                                                                                                                      |
| `money`    | `bigint` rupiah bulat    | `RupiahInput`                        |                                                                                                                                                                                      |
| `date`     | `date`                   | `DatePicker`                         | berakhiran `Date` (`dueDate`)                                                                                                                                                        |
| `boolean`  | `boolean` default false  | `Checkbox`                           | berawalan `is`/`has`                                                                                                                                                                 |
| `enum`     | `varchar(30)` + CHECK    | `OptionSelect` + filter di daftar    | `options`: `{ "NILAI_KAPITAL": "Label" }`; `tones` (opsional, untuk status): `{ "NILAI_KAPITAL": "success" }` → badge berwarna (`success`, `active`, `pending`, `warning`, `danger`) |
| `ref`      | `varchar(36)` FK + index | `SearchSelect` dari tabel rujukan    | berakhiran `Id` (`customerId`); `references`: nama tabel; `refLabel`: kolom label (bawaan `name`)                                                                                    |

Tabel rujukan (`ref`) harus sudah ada dan berpola tabel bisnis (kolom label wajib diisi,
`tenantColumn()` di mode multi). Biasanya: buat modul master dulu (`categories`,
`customers`, sebaiknya dengan `activeToggle`), baru modul yang merujuknya.

**Hapus = hapus permanen.** FK `RESTRICT` membuat database menolak menghapus data yang masih
dirujuk (mis. kategori yang dipakai produk); action menangkapnya dan menampilkan
"Kategori ini masih dipakai di data Produk, ...". Salinan lengkap data yang dihapus disimpan
di audit log (`oldValues`).

## 3. Setelah generate

1. Periksa SQL migration, lalu `pnpm db:migrate`.
2. `pnpm typecheck && pnpm lint` (hasil generator lolos tanpa perubahan).
3. Tulis **aturan bisnis** di `features/<nama>/actions.ts`, fungsi `checkBusinessRules()`
   (mis. "harga jual tidak boleh di bawah modal", "stok tidak boleh minus"). Hitungan murni
   yang perlu diuji taruh di `service.ts`.
4. Sesuaikan tampilan bila perlu: kolom tabel (`components/<nama>-table.tsx`), urutan
   field form, deskripsi halaman.
5. Multi tenant: uji isolasi dua usaha ([MULTI-TENANT.md](./MULTI-TENANT.md) bagian 6).

Yang **tidak** dibuat generator (ditulis manual karena khas tiap bisnis): alur status
bertahap/persetujuan, transaksi header-detail (nota + barisnya), laporan, ekspor, dan
notifikasi. Pola Server Action-nya tetap sama dengan hasil generator.

<!-- [example:start] -->

## 4. Menghapus modul Example

Example (data master) dan Example Penjualan (transaksi) adalah acuan tampilan selama
pengembangan. Hapus setelah minimal satu modul master dan satu modul transaksi asli
disetujui tampilannya, sebelum aplikasi dipakai klien:

```bash
pnpm remove:example --acuan products,sales --dry-run   # lihat rencana
pnpm remove:example --acuan products,sales             # hapus kode + buat migration DROP TABLE
pnpm db:migrate && pnpm typecheck && pnpm lint
```

Rujukan "Contoh acuan" di `CLAUDE.md` berpindah ke modul di `--acuan`. Perintah berhenti tanpa
mengubah apa pun bila kode lain masih memakai kedua modul itu. Kode modul Example di berkas
bersama diberi tanda `[example]`; jangan menulis kode asli di dalam tanda itu. Di repo starter
perintah ini ditolak.

<!-- [example:end] -->
