// Label & pengelompokan aksi audit log untuk halaman /audit.
// Daftar aksinya sendiri (AuditAction) ada di lib/audit.ts; `satisfies`
// memastikan setiap aksi baru wajib diberi label & kategori di sini.

import type { Tone } from "@/components/tone-badge";
import type { AuditAction } from "@/lib/audit";

export const AUDIT_CATEGORIES = [
  "AUTH",
  "USER",
  "TENANT", // [multi-tenant]
  "BILLING", // [multi-tenant]
  "EXAMPLE", // [example]
  "EXAMPLE_SALE", // [example]
  // [gen:audit-categories]
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  AUTH: "Login & akun",
  USER: "Pengguna",
  TENANT: "Usaha", // [multi-tenant]
  BILLING: "Langganan & pengaturan", // [multi-tenant]
  EXAMPLE: "Example", // [example]
  EXAMPLE_SALE: "Example Penjualan", // [example]
  // [gen:audit-category-labels]
};

type ActionInfo = { label: string; category: AuditCategory; tone: Tone };

// tone mengikuti aturan warna components/tone-badge.tsx: success = berhasil,
// active = berjalan/berubah, pending = netral, warning = perlu perhatian,
// danger = ditolak/bermasalah.
export const AUDIT_ACTIONS = {
  LOGIN_SUCCESS: { label: "Login", category: "AUTH", tone: "pending" },
  LOGIN_FAILED: { label: "Login gagal", category: "AUTH", tone: "danger" },
  LOGOUT: { label: "Logout", category: "AUTH", tone: "pending" },
  SESSION_REVOKED: { label: "Keluarkan perangkat", category: "AUTH", tone: "warning" },
  PASSWORD_CHANGED: { label: "Ganti password", category: "AUTH", tone: "active" },
  USER_CREATED: { label: "Tambah pengguna", category: "USER", tone: "success" },
  USER_UPDATED: { label: "Ubah pengguna", category: "USER", tone: "active" },
  USER_ACTIVATED: { label: "Aktifkan pengguna", category: "USER", tone: "success" },
  USER_DEACTIVATED: { label: "Nonaktifkan pengguna", category: "USER", tone: "danger" },
  USER_PASSWORD_RESET: { label: "Reset password", category: "USER", tone: "warning" },
  TENANT_CREATED: { label: "Tambah usaha", category: "TENANT", tone: "success" }, // [multi-tenant]
  TENANT_UPDATED: { label: "Ubah usaha", category: "TENANT", tone: "active" }, // [multi-tenant]
  TENANT_ACTIVATED: { label: "Aktifkan usaha", category: "TENANT", tone: "success" }, // [multi-tenant]
  TENANT_DEACTIVATED: { label: "Nonaktifkan usaha", category: "TENANT", tone: "danger" }, // [multi-tenant]
  SUBSCRIPTION_CLAIMED: { label: "Klaim pembayaran langganan", category: "BILLING", tone: "pending" }, // [multi-tenant]
  SUBSCRIPTION_PAYMENT_ACCEPTED: { label: "Terima pembayaran langganan", category: "BILLING", tone: "success" }, // [multi-tenant]
  SUBSCRIPTION_PAYMENT_REJECTED: { label: "Tolak pembayaran langganan", category: "BILLING", tone: "danger" }, // [multi-tenant]
  SUBSCRIPTION_RECORDED: { label: "Catat pembayaran langsung", category: "BILLING", tone: "success" }, // [multi-tenant]
  PLAN_PRICES_UPDATED: { label: "Ubah harga paket", category: "BILLING", tone: "active" }, // [multi-tenant]
  TENANT_PRICES_UPDATED: { label: "Ubah harga khusus usaha", category: "BILLING", tone: "active" }, // [multi-tenant]
  SETTINGS_UPDATED: { label: "Ubah pengaturan platform", category: "BILLING", tone: "active" }, // [multi-tenant]
  // [example:start]
  EXAMPLE_CREATED: { label: "Tambah example", category: "EXAMPLE", tone: "success" },
  EXAMPLE_UPDATED: { label: "Ubah example", category: "EXAMPLE", tone: "active" },
  EXAMPLE_DELETED: { label: "Hapus example", category: "EXAMPLE", tone: "danger" },
  EXAMPLE_ACTIVATED: { label: "Aktifkan example", category: "EXAMPLE", tone: "success" },
  EXAMPLE_DEACTIVATED: { label: "Nonaktifkan example", category: "EXAMPLE", tone: "warning" },
  EXAMPLE_SALE_CREATED: { label: "Tambah penjualan", category: "EXAMPLE_SALE", tone: "success" },
  EXAMPLE_SALE_UPDATED: { label: "Ubah draf penjualan", category: "EXAMPLE_SALE", tone: "active" },
  EXAMPLE_SALE_FINALIZED: { label: "Finalkan penjualan", category: "EXAMPLE_SALE", tone: "success" },
  EXAMPLE_SALE_CANCELLED: { label: "Batalkan penjualan", category: "EXAMPLE_SALE", tone: "danger" },
  EXAMPLE_SALE_DELETED: { label: "Hapus draf penjualan", category: "EXAMPLE_SALE", tone: "danger" },
  // [example:end]
  // [gen:audit-action-labels]
} as const satisfies Record<AuditAction, ActionInfo>;

// Aksi lama yang tidak (lagi) dikenal tetap ditampilkan apa adanya.
export function auditActionInfo(action: string): ActionInfo {
  return (AUDIT_ACTIONS as Record<string, ActionInfo>)[action] ?? { label: action, category: "AUTH", tone: "pending" };
}

export function auditActionsOf(category: AuditCategory): AuditAction[] {
  return (Object.keys(AUDIT_ACTIONS) as AuditAction[]).filter((action) => AUDIT_ACTIONS[action].category === category);
}

// Batas baris yang dimuat sekaligus; data lebih lama dicari lewat filter.
export const AUDIT_PAGE_LIMIT = 500;
