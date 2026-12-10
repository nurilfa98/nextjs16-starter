// Mode tenancy aplikasi.
// [onboarding:start]
// Dipilih SATU KALI saat onboarding proyek baru (docs/ONBOARDING.md) dan tidak
// diubah lagi setelah ada data.
// [onboarding:end]
// [after-onboarding] // Dipilih satu kali saat proyek dimulai dan tidak diubah lagi setelah ada data.
//
// - "single": satu aplikasi = satu perusahaan/usaha klien (aplikasi kustom
//   sesuai proses bisnis klien). Admin login langsung masuk ke menu aplikasi.
// - "multi" : satu aplikasi dipakai banyak perusahaan/usaha (layanan SaaS).
//   Admin platform login ke halaman kartu usaha (/tenants), memilih usaha,
//   baru masuk ke menu usaha itu. Pengguna usaha terikat satu usaha
//   (users.tenant_id) dan hanya melihat data usahanya.
//
// Cara kerja dan aturan menulis fitur di dalamnya: docs/MULTI-TENANT.md.
// [onboarding:start]
// Seluruh kode multi tenant memakai penanda khusus. Mode dipilih dengan
// `node scripts/setup-tenancy.mjs <single|multi>`: mode single menghapus kode
// multi tenant (file ini ikut dihapus).
// [onboarding:end]
//
// File ini tidak memakai `server-only` karena Client Component juga membacanya.

export type TenancyMode = "single" | "multi";

// `as TenancyMode` agar TypeScript tidak mempersempit tipenya jadi literal
// (yang membuat setiap perbandingan dengan mode lain dianggap error).
// [onboarding] // Starter berjalan sebagai multi tenant (kodenya memuat semua bagian multi tenant).
export const TENANCY_MODE = "multi" as TenancyMode;

export const IS_MULTI_TENANT = TENANCY_MODE === "multi";

// Sebutan "tenant" di UI. Ganti sesuai bidang usaha: "Usaha", "Toko",
// "Klinik", "Cabang", "Sekolah", dst. Identifier di kode tetap `tenant`.
export const TENANT_LABEL = "Usaha";
