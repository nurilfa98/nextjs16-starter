// Daftar menu aplikasi. Ditampilkan sebagai kotak ikon di halaman / (tepat
// setelah login) dan labelnya dipakai breadcrumb di header. Aplikasi ini TIDAK
// punya sidebar: menu baru HANYA ditambahkan di sini.
//
// Cara menambah menu: (1) tambahkan satu objek di MENU_ITEMS, (2) tambahkan
// label segmen URL-nya di SEGMENT_LABELS agar breadcrumb tampil benar.
//
// `permission` (opsional) menentukan siapa yang melihat menu tersebut. Bila
// berupa daftar, cukup punya SALAH SATU permission (lihat canSeeMenu).
// Ini hanya soal tampilan: halamannya sendiri tetap wajib memanggil
// requirePermission() dari lib/auth/dal.ts.

import { BugIcon, FileClockIcon, UsersIcon, type LucideIcon } from "lucide-react";
import { CreditCardIcon } from "lucide-react"; // [multi-tenant]
import { ClipboardListIcon, ReceiptTextIcon } from "lucide-react"; // [example]
// [gen:menu-icons]
import { can, type Permission, type PermissionSubject } from "@/lib/auth/permissions";
import { IS_MULTI_TENANT } from "@/lib/tenancy"; // [multi-tenant]
import { TENANT_LABEL } from "@/lib/tenancy"; // [multi-tenant]

export type MenuItem = {
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  // Kata lain yang ikut dicocokkan oleh kolom pencarian menu.
  keywords?: string[];
  permission?: Permission | Permission[];
  // [multi-tenant:start]
  // true = halaman tingkat platform: tampil sebagai tab platform (PLATFORM_PAGES)
  // dan TIDAK ikut kotak menu usaha.
  platformOnly?: boolean;
  // Disembunyikan bagi user yang punya permission ini (mis. Langganan tidak tampil
  // bagi akun platform, yang mengelolanya dari detail usaha).
  hideWith?: Permission;
  // [multi-tenant:end]
};

// Hanya butuh `role`, jadi bisa dipanggil dengan CurrentUser maupun objek
// `{ role }` yang dikirim server ke Client Component.
export function canSeeMenu(user: PermissionSubject, item: MenuItem) {
  if (IS_MULTI_TENANT && item.platformOnly) return false; // [multi-tenant]
  if (IS_MULTI_TENANT && item.hideWith && can(user, item.hideWith)) return false; // [multi-tenant]
  if (!item.permission) return true;
  const permissions = Array.isArray(item.permission) ? item.permission : [item.permission];
  return permissions.some((permission) => can(user, permission));
}

export const MENU_ITEMS: MenuItem[] = [
  {
    title: "Pengguna",
    description: "Akun pengguna & role",
    href: "/users",
    icon: UsersIcon,
    keywords: ["user", "akun", "role", "admin"],
    permission: "user:view",
  },
  {
    title: "Audit Log",
    description: "Riwayat perubahan data",
    href: "/audit",
    icon: FileClockIcon,
    keywords: ["riwayat", "log", "jejak"],
    permission: "audit:view",
  },
  {
    title: "Error Log",
    description: "Error server & browser",
    href: "/error-logs",
    icon: BugIcon,
    keywords: ["error", "bug", "masalah", "kesalahan"],
    permission: "error-log:view",
    platformOnly: true, // [multi-tenant]
  },
  // [example:start]
  {
    title: "Example",
    description: "Acuan pola CRUD modul baru",
    href: "/examples",
    icon: ClipboardListIcon,
    keywords: ["contoh", "crud", "acuan", "template"],
    permission: "example:view",
  },
  {
    title: "Example Penjualan",
    description: "Acuan transaksi & baris barang",
    href: "/example-sales",
    icon: ReceiptTextIcon,
    keywords: ["contoh", "transaksi", "nota", "acuan"],
    permission: "example-sale:view",
  },
  // [example:end]
  // [gen:menu-items] pnpm gen:feature menambahkan menu modul baru di atas baris ini
  // [multi-tenant:start]
  {
    // Selalu paling akhir: status langganan usaha & pilihan paket.
    title: "Langganan",
    description: "Masa aktif & paket",
    href: "/subscription",
    icon: CreditCardIcon,
    keywords: ["bayar", "paket", "perpanjang", "tagihan"],
    permission: "subscription:view",
    hideWith: "subscription:manage",
  },
  // [multi-tenant:end]
];

// Label tiap segmen URL untuk breadcrumb (page-breadcrumb.tsx). Segmen yang
// tidak terdaftar di sini (id atau kode dinamis seperti /users/<id>) tampil
// sebagai "Detail".
export const SEGMENT_LABELS: Record<string, string> = {
  users: "Pengguna",
  new: "Tambah",
  audit: "Audit Log",
  tenants: TENANT_LABEL, // [multi-tenant]
  subscription: "Langganan", // [multi-tenant]
  billing: "Tagihan", // [multi-tenant]
  settings: "Pengaturan platform", // [multi-tenant]
  "error-logs": "Error Log",
  notifications: "Notifikasi",
  profile: "Profil",
  examples: "Example", // [example]
  "example-sales": "Example Penjualan", // [example]
  // [gen:segment-labels]
};

export const DYNAMIC_SEGMENT_LABEL = "Detail";

// [multi-tenant:start]
// Halaman platform Superadmin, tampil sebagai tab di atas halaman
// (components/layout/platform-nav.tsx) pengganti kotak menu. Pengguna & Audit Log
// milik tiap usaha: dibuka setelah Superadmin masuk ke usaha itu.
export const PLATFORM_PAGES: { title: string; href: string }[] = [
  { title: TENANT_LABEL, href: "/tenants" },
  { title: "Tagihan", href: "/billing" },
  { title: "Error Log", href: "/error-logs" },
  { title: "Pengaturan", href: "/settings" },
];

// Halaman cocok dengan href bila URL-nya sama atau berada di bawahnya
// (misal /tenants/123 tetap termasuk tab "Usaha").
export function matchesPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isPlatformPath(pathname: string) {
  return PLATFORM_PAGES.some((page) => matchesPath(pathname, page.href));
}
// [multi-tenant:end]
