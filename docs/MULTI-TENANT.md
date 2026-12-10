# Single Tenant vs Multi Tenant

<!-- [onboarding:start] -->

Starter ini memuat **dua model aplikasi sekaligus**. Model dipilih **satu kali**
saat onboarding proyek baru ([ONBOARDING.md](./ONBOARDING.md), langkah 2A), lalu
`node scripts/setup-tenancy.mjs <single|multi>` menetapkannya: kode model yang
tidak dipilih dibuang. Dokumen ini menjelaskan perbedaannya, cara kerja kode
multi tenant, dan cara menulis fitur di dalamnya.
<!-- [onboarding:end] -->
<!-- [after-onboarding] Proyek ini memakai model **multi tenant**: satu aplikasi dipakai banyak usaha. Dokumen ini menjelaskan cara kerja isolasi data, langganan, dan cara menulis fitur di dalamnya. -->

## 1. Dua model

|                     | **Single tenant** (kustom)                                                                                                                                               | **Multi tenant** (layanan SaaS)                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Gambaran            | Satu aplikasi = satu perusahaan/usaha klien. Dibuat mengikuti keadaan dan proses bisnis nyata klien itu.                                                                 | Satu aplikasi dipakai banyak perusahaan/usaha (pelanggan) sekaligus.                               |
| Cocok bila          | Klien meminta aplikasi sesuai prosesnya sendiri; alurnya khas, jarang dipakai usaha lain.                                                                                | Kebutuhannya umum di banyak usaha sejenis (kasir, stok, absensi) sehingga layak dijual berulang.   |
| Biaya klien         | Mahal di awal (biaya development) + biaya layanan bulanan: domain, server, maintenance aplikasi, dan layanan pihak luar (Cloudflare R2, Resend, WhatsApp Business, dst). | Murah: langganan per usaha (bagian 7), biaya server dan pengembangan ditanggung bersama pelanggan. |
| Siapa login pertama | Superadmin (developer), lalu admin usaha.                                                                                                                                | Superadmin (penyedia aplikasi), lalu pengguna tiap usaha.                                          |
| Layar setelah login | Semua role langsung ke kotak menu (`/`).                                                                                                                                 | Superadmin: halaman kartu usaha (`/tenants`). Pengguna usaha: langsung kotak menu usahanya.        |
| Data                | Satu usaha, tanpa kolom `tenant_id`.                                                                                                                                     | Setiap tabel bisnis punya `tenant_id`; setiap query disaring per usaha.                            |
| Kompleksitas kode   | Paling sederhana.                                                                                                                                                        | Ada lapisan isolasi data dan langganan yang wajib diikuti di setiap fitur (bagian 5 dan 6).        |

<!-- [onboarding:start] -->

Aturan pilih: **bila ragu, pilih single tenant.** Multi tenant menambah beban di
setiap fitur (isolasi data, paket, penagihan) dan baru sepadan bila memang akan
dijual ke banyak usaha. Memindahkan single → multi di tengah proyek berarti
menambah `tenant_id` ke semua tabel berisi data: jangan dijadikan rencana cadangan.
<!-- [onboarding:end] -->

## 2. Alur layar

```
SINGLE, semua role
  login ──► /  (kotak menu)

MULTI, Superadmin
  login ──► /tenants  (kartu usaha + tab platform: Usaha · Tagihan · Error Log · Pengaturan)
              │  klik "Buka" pada kartu
              ▼
            /  (kotak menu usaha itu) + pita "Melihat usaha X  [Ganti] [Keluar]"

MULTI, pengguna usaha (ADMIN / USER)
  login ──► /  (kotak menu usahanya; nama usaha di header; tidak bisa membuka /tenants)
```

Sebutan "usaha" di UI diatur lewat `TENANT_LABEL` di `src/lib/tenancy.ts`
(`"Usaha"`, `"Toko"`, `"Klinik"`, `"Cabang"`, dst). Identifier di kode tetap `tenant`.
Judul, tombol, dan kartu memakai `TENANT_LABEL`; sebagian pesan kesalahan dan teks
penjelasan langganan ditulis "usaha" langsung, jadi cari-ganti kata itu bila label diubah.

## 3. Role dan hak

| Role         | Terikat usaha (`users.tenant_id`) | Boleh                                                                                                                                                                                                                                |
| ------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SUPERADMIN` | tidak                             | Semua: kelola usaha, tagihan, Pengaturan platform, Error Log, dan membuka usaha mana pun (lalu mengelola pengguna & data di dalamnya). Satu akun (developer), dibuat lewat terminal, tersembunyi dari daftar pengguna dan audit log. |
| `ADMIN`      | ya                                | Kelola pengguna & audit log **usahanya sendiri**, dan membayar langganan usahanya.                                                                                                                                                   |
| `USER`       | ya                                | Sesuai permission fitur; tidak ada akses kelola.                                                                                                                                                                                     |

Dijaga di database: `ck_users_platform_tenant` melarang `SUPERADMIN` punya `tenant_id`. Setiap usaha wajib punya minimal satu `ADMIN` aktif
(`features/users/service.ts`). Pengguna dari usaha yang dinonaktifkan atau dihapus
tidak bisa login (pesan jelas di form login, dan `getCurrentUser()` mengembalikan `null`).

Cara membuat akun pertama: `pnpm db:create-superadmin` → login → atur **Pengaturan** (harga
paket, rekening) → tambah usaha di `/tenants` → **Buka** usaha itu → menu **Pengguna** untuk
menambah `ADMIN` usaha.

## 4. Peta kode multi tenant

<!-- [onboarding:start] -->

Semua kode multi tenant memakai **penanda** agar bisa dibuang otomatis:

| Penanda                                             | Arti                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `// [multi-tenant:start]` … `// [multi-tenant:end]` | Blok baris (di JSX: `{/* … */}`; di `.md`: `<!-- … -->`).                             |
| `kode; // [multi-tenant]`                           | Satu baris.                                                                           |
| `// [single-tenant] kode;`                          | Pengganti mode single, ditulis sebagai komentar; diaktifkan saat mode single dipilih. |
| `[setup-tenancy:start]` … `[setup-tenancy:end]`     | Langkah yang hanya berguna sebelum skrip setup dijalankan; dibuang di kedua mode.     |

<!-- [onboarding:end] -->

File dan folder yang **seluruhnya** khusus multi tenant:

| Path                                                               | Fungsi                                                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `src/lib/tenancy.ts`                                               | `TENANCY_MODE`, `IS_MULTI_TENANT`, `TENANT_LABEL`.                                                      |
| `src/lib/auth/active-tenant.ts`                                    | Cookie usaha aktif (Superadmin).                                                                        |
| `src/lib/auth/tenant-context.ts`                                   | Menentukan usaha yang sedang dibuka untuk satu user, status langganannya, dan siapa yang ditolak masuk. |
| `src/lib/auth/tenant-scope.ts`                                     | `tenantScope()` dan `currentTenantScope()`: syarat `WHERE` per usaha.                                   |
| `src/lib/subscription-access.ts`                                   | Aturan masa gratis dan kunci (fungsi murni).                                                            |
| `src/lib/platform-settings.ts`, `src/lib/bank.ts`                  | Pengaturan platform (satu baris) dan format rekening bank.                                              |
| `src/features/tenants/`                                            | Query, Server Action, dan komponen usaha (kartu, form, aktif/nonaktif, pita usaha aktif).               |
| `src/features/subscriptions/`                                      | Harga paket, tagihan, pembayaran, pengingat WhatsApp, dan komponennya.                                  |
| `src/features/settings/`                                           | Pengaturan platform: masa gratis, kontak, rekening, QRIS.                                               |
| `src/app/(app)/tenants/`, `subscription/`, `billing/`, `settings/` | Halaman `/tenants`, `/subscription`, `/billing`, `/settings`.                                           |
| `src/app/api/qris/`, `src/app/api/payments/`                       | Gambar QRIS dan bukti transfer (privat, setelah cek hak akses).                                         |
| `src/components/layout/platform-nav.tsx`                           | Tab platform di atas halaman.                                                                           |

Titik sentuh di file bersama: `lib/db/schema.ts` (tabel `tenants` dan langganan,
`users.tenant_id`, `audit_logs.tenant_id`, `tenantColumn()`), `lib/auth/roles.ts` &
`permissions.ts` (`isSuperadmin`, `tenant:manage`, `subscription:*`, `settings:manage`),
`lib/auth/dal.ts` (`activeTenant`, `platformContext`, `requireTenant()`, penguncian),
`lib/audit.ts` (`tenantId`), `proxy.ts` (header `x-pathname`), `features/users/*` dan
`features/audit/*` (data disaring per usaha), `features/auth/actions.ts` (blokir login),
`components/layout/nav-config.ts`, `menu-launcher.tsx`, `app-header.tsx`,
`app/(app)/layout.tsx`, `app/(app)/page.tsx`, `app/api/cron/cleanup/route.ts`.

## 5. Cara isolasi data bekerja

1. **Siapa dan usaha mana.** `getCurrentUser()` (DAL) memuat `tenantId` (usaha user),
   `activeTenant` (usaha yang sedang dibuka, beserta status langganannya), dan
   `platformContext` (Superadmin yang belum membuka usaha). Pengguna usaha
   **selalu** terikat usahanya; cookie usaha aktif hanya dipakai Superadmin dan
   diverifikasi ke database.
2. **tenantId tidak pernah dari browser.** Selalu dari `requireTenant()` atau
   `user.activeTenant`, bukan dari form, query string, atau argumen Server Action.
3. **Setiap query disaring.** `tenantScope(tabel.tenantId, tenantId)` wajib di setiap
   query tabel bisnis. Tanpanya, data usaha lain ikut terbaca.
4. **Audit log** menyimpan `tenant_id` (diturunkan dari usaha pelaku, atau diisi
   eksplisit oleh akun platform yang bekerja di dalam usaha), dan halaman Audit
   hanya menampilkan log usaha yang dibuka (tanpa usaha dibuka: log tingkat platform).
5. **Cache.** `getCurrentUser()` memakai `'use cache: private'` dengan cookie usaha
   aktif sebagai bagian kunci cache, jadi berpindah usaha langsung berlaku.

## 6. Checklist fitur baru

Tambahan di atas checklist [CONVENTIONS.md](./CONVENTIONS.md) bagian 7. Modul hasil
`pnpm gen:feature` ([GENERATOR.md](./GENERATOR.md)) sudah memenuhi butir 1-6 dan 8 otomatis;
tinggal butir 7 (bila ada upload) dan 10.

1. **Tabel**: tambah `tenantId: tenantColumn()` dan `index("idx_<tabel>_tenant_id")`.
   Tabel referensi global (daftar provinsi, dst.) tidak memakainya.
2. **Constraint unik** yang bermakna per usaha harus menyertakan `tenant_id`
   (misalnya kode barang unik **per usaha**, bukan seluruh aplikasi):
   `uniqueIndex("uq_products_tenant_id_code").on(t.tenantId, t.code)`.
3. **Halaman & action**: pakai `requireTenant("permission")` (bukan
   `requirePermission`), lalu `const { tenantId } = ...`.
4. **Query**: `where(and(tenantScope(tabel.tenantId, tenantId), ...))`.
   Query yang menerima id dari browser (detail, ubah, hapus) wajib menyaring
   `tenantId` juga, bukan hanya `id`: itulah yang mencegah usaha A membuka data B
   dengan menebak id.
5. **Insert**: isi `tenantId` dari sesi, bukan dari input.
6. **Audit**: `logAudit` otomatis memakai usaha pelaku. Untuk aksi yang bisa dilakukan
   akun platform di dalam usaha, tambahkan `tenantId: actor.activeTenant?.id ?? null`.
7. **File upload** (R2/`lib/storage.ts`): beri awalan `tenants/<tenantId>/` pada key.
8. **Menu** dan **tab platform**: menu fitur usaha ditambahkan di `MENU_ITEMS`
   seperti biasa. Halaman yang khusus platform ditandai `platformOnly: true` dan
   dimasukkan ke `PLATFORM_PAGES` di `nav-config.ts`.
9. **Penguncian**: saat langganan habis hanya kotak menu (`/`, dengan gembok),
   `/subscription`, `/profile`, dan `/notifications` yang terbuka untuk admin usaha. Halaman dan Server Action fitur
   baru otomatis ikut terkunci karena memakai `verifySession()`; tidak perlu kode
   tambahan.
10. **Uji isolasi**: buat dua usaha, isi data di A, login sebagai admin B, pastikan
    data A tidak muncul di daftar maupun lewat URL detail (harus 404).

## 7. Langganan & penagihan per usaha

Setiap usaha punya masa aktif (`tenants.subscription_until`). Usaha baru mendapat **masa
gratis** (default 30 hari, diatur di Pengaturan). Setelah itu usaha membayar paket
**1 bulan, 6 bulan, atau 1 tahun**. Pembayaran manual (transfer bank dan/atau QRIS
statis) yang diperiksa admin platform; belum ada payment gateway.

**Harga**

- Admin platform mengisi **harga per bulan** + **diskon 6 bulan** & **diskon 1 tahun**
  (%) di Pengaturan. Harga 6 bulan dan 1 tahun **dihitung otomatis**
  (`harga × N × (100 − diskon) / 100`, `features/subscriptions/pricing.ts`); admin usaha
  melihat "setara Rp x/bulan, hemat y %". Harga per bulan 0 = paket belum dijual.
- **Harga khusus per usaha** (hasil negosiasi) diatur di detail usaha dengan rumus yang
  sama dan menggantikan harga standar untuk usaha itu. Hasil yang sama dengan harga
  standar tidak disimpan sebagai harga khusus. Harga standar hanya dicoret di halaman
  admin usaha bila harga khusus **lebih murah**.
- Harga tiap tagihan adalah **snapshot**: mengubah harga tidak mengubah tagihan lama.

**Alur pembayaran**

1. Admin usaha membuka menu **Langganan**: status masa aktif dan tiga kartu paket.
2. Memilih paket menampilkan nominal, rekening bank (boleh lebih dari satu) dan/atau QRIS,
   serta form "Saya sudah bayar". **Memilih paket tidak menyimpan apa pun.**
3. "Saya sudah bayar" **wajib mengunggah bukti** (foto/PDF, maks. 3 MB). Saat itulah tagihan
   tercatat (`CLAIMED`). Harga dihitung ulang di server. Admin platform mendapat WhatsApp
   (bila nomornya diisi). Klaim **tidak mengubah akses**. Satu tagihan terbuka per usaha.
4. Admin platform memeriksa di menu **Tagihan** (lencana jumlah yang menunggu): **Terima**
   dengan nominal yang benar-benar masuk (total ≥ harga → `ACTIVE`/lunas dan masa usaha
   diperpanjang; kurang → `UNDERPAID`, admin usaha mengirim bukti kekurangan pada tagihan
   yang sama) atau **Tolak** dengan alasan wajib (belum ada yang diterima → `REJECTED`,
   status akhir). Admin usaha dikabari lewat WhatsApp. Tidak ada tombol batalkan.
5. Admin platform juga bisa **mencatat pembayaran langsung** dari detail usaha (tunai/
   transfer saat kunjungan). Dijaga berlapis karena tidak bisa dibatalkan: tertutup
   secara default, tombol hijau, dan dialog konfirmasi.
6. **Perpanjangan** dihitung dari tanggal berakhir yang sedang berjalan bila masih di
   masa depan; bila sudah habis, dari tanggal lunas. Dalam transaksi dengan baris usaha
   dikunci, jadi dua konfirmasi bersamaan tidak saling menimpa.

**Status akses** (turunan, `lib/subscription-access.ts`; tidak ada job harian)

| Status    | Syarat                                                          | Akibat                                     |
| --------- | --------------------------------------------------------------- | ------------------------------------------ |
| `TRIAL`   | belum pernah ada tagihan lunas, `subscription_until` ≥ sekarang | normal, spanduk H-7                        |
| `ACTIVE`  | ada tagihan lunas, `subscription_until` ≥ sekarang              | normal, spanduk H-7                        |
| `EXPIRED` | lewat `subscription_until` (masa gratis atau langganan habis)   | **langsung terkunci**, tanpa masa tenggang |

**Terkunci**: admin usaha masih bisa login, semua menu tampil dengan ikon gembok, tetapi
hanya **Langganan**, Profil, dan Notifikasi yang terbuka (menu lain mengarah ke Langganan
dengan penjelasan). **Pengguna biasa tidak bisa login** (form login menjelaskan sebabnya).
Akun platform tidak pernah dikunci. Pengecekan di `verifySession()`; path halaman dibaca
dari header `x-pathname` yang dipasang `proxy.ts`, jadi Server Action fitur lain pun ikut
terkunci. `tenants.is_active` tetap saklar manual admin platform dan terpisah dari langganan.

**Pengingat**: spanduk di dalam aplikasi untuk admin usaha mulai H-7 sampai habis,
dan WhatsApp H-3 dan H-1 ke semua `ADMIN` aktif ber-nomor lewat tugas harian
`/api/cron/cleanup` (`features/subscriptions/reminders.ts`; `tenants.last_reminder_key`
mencegah kiriman dobel). WhatsApp terkirim hanya bila `FONNTE_TOKEN` diisi; tanpa itu,
isi pesan tampil di terminal saat development.

**Data**

| Tabel                   | Isi                                                                                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform_settings`     | Satu baris: nomor WhatsApp admin, key gambar QRIS, masa gratis, diskon 6 bulan & 1 tahun. Dibuat saat pertama kali disimpan; sebelum itu memakai nilai bawaan. |
| `payment_bank_accounts` | Rekening tujuan transfer (boleh banyak).                                                                                                                       |
| `subscription_plans`    | Harga standar total per periode (`months` 1/6/12).                                                                                                             |
| `tenant_plan_prices`    | Harga khusus per usaha dan periode.                                                                                                                            |
| `subscriptions`         | Satu tagihan per periode: `price` (snapshot), `amount_paid`, `status` (`CLAIMED`/`UNDERPAID`/`ACTIVE`/`REJECTED`), periode, alasan tolak.                      |
| `subscription_payments` | Satu baris per bukti transfer: status, key bukti, nominal diterima, catatan admin. Tidak pernah dihapus.                                                       |
| `tenants` (+kolom)      | `subscription_until`, `last_reminder_key`.                                                                                                                     |

Semua aksi tercatat di audit log (kategori "Langganan & pengaturan"). File bukti dan QRIS
privat (`lib/storage.ts`), dilayani `/api/payments/[id]/proof` dan `/api/qris` setelah cek
hak akses. Paket bertingkat per fitur (mis. Dasar/Lengkap), pembayaran otomatis (QRIS
dinamis lewat payment gateway), dan pembatasan fitur per paket **belum disediakan**;
tambahkan sesuai produk.

## 8. Menonaktifkan usaha

Usaha **tidak bisa dihapus lewat aplikasi**, hanya **dinonaktifkan** (halaman detail usaha,
kartu Status). Usaha nonaktif: penggunanya tidak bisa masuk, datanya tetap utuh, dan bisa
diaktifkan kembali kapan saja. Tagihan dan pembayaran usaha tidak pernah dihapus (jejak
keuangan).

Menghapus usaha beserta datanya sengaja tidak disediakan: datanya milik pelanggan, dan FK
`RESTRICT` membuat database menolak selama masih ada data yang merujuknya. Bila memang
perlu, tulis skrip terminal yang menghapus per tabel (anak dulu, lalu induk) dalam satu
transaksi.

## 9. Batasan yang diketahui

- **Email pengguna unik di seluruh aplikasi** (login memakai email tanpa memilih
  usaha). Satu orang yang bekerja di dua usaha butuh dua email.
- **Memindahkan pengguna antarusaha** tidak didukung; buat akun baru.
- **Pembayaran langganan manual**: tidak ada payment gateway, paket bertingkat, kuota
  pengguna, atau pembatasan fitur per paket.
- **Error Log** tingkat platform (tidak dipisah per usaha), hanya untuk Superadmin.
- **Teks "usaha"** pada pesan langganan tidak otomatis mengikuti `TENANT_LABEL`.

<!-- [onboarding:start] -->

## 10. Menetapkan mode

```bash
node scripts/setup-tenancy.mjs single --dry-run   # lihat rencana, tanpa mengubah apa pun
node scripts/setup-tenancy.mjs single             # aplikasi satu perusahaan
node scripts/setup-tenancy.mjs multi              # aplikasi banyak perusahaan
```

Jalankan **sekali**, dari akar proyek, **sebelum** database proyek dimigrasi dan
dengan working tree git yang bersih (supaya hasilnya mudah ditinjau atau dibatalkan).

- `single`: menghapus semua file di tabel bagian 4, membuang baris/blok bertanda,
  mengaktifkan baris `[single-tenant]`, membuat ulang `database/migrations`
  (`0000_init` dari schema, tanpa tabel `tenants` dan langganan), memformat dengan
  Prettier, lalu menghapus skrip ini. Gunakan `--keep-migrations` bila migration tidak
  boleh disentuh (jarang diperlukan; hasilnya migration lama tidak cocok lagi dengan
  schema).
- `multi`: membuang penanda (kode dipertahankan), membuang baris `[single-tenant]`,
  mengubah `TENANCY_MODE` menjadi `"multi"`, lalu menghapus skrip ini.

Sesudahnya: `pnpm typecheck && pnpm lint`, lalu tinjau `git diff --stat`.
<!-- [onboarding:end] -->
