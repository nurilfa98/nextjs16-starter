// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Konstanta fitur langganan yang dipakai server & browser (docs/MULTI-TENANT.md bagian 7).

import type { TenantAccessStatus } from "@/lib/subscription-access";

// Status tagihan di tabel subscriptions. "Habis" tidak disimpan: dihitung dari
// ends_at (lib/subscription-access.ts).
// Admin usaha klik "Saya sudah bayar" + bukti → CLAIMED. Admin platform memeriksa
// bukti dan mengisi nominal yang masuk: cukup → ACTIVE (lunas); kurang → UNDERPAID
// (admin usaha mengirim bukti kekurangan pada tagihan yang sama → CLAIMED lagi);
// dana tidak masuk/bukti palsu → REJECTED (status akhir, mulai lagi dari pilihan
// paket). Memilih paket saja tidak menyimpan apa pun.
export const SUBSCRIPTION_STATUSES = ["CLAIMED", "UNDERPAID", "ACTIVE", "REJECTED"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  CLAIMED: "Menunggu konfirmasi",
  UNDERPAID: "Kurang bayar",
  ACTIVE: "Lunas",
  REJECTED: "Ditolak",
};

// Status yang masih "terbuka" (belum lunas/ditolak): satu usaha hanya boleh punya satu.
export const OPEN_SUBSCRIPTION_STATUSES = ["CLAIMED", "UNDERPAID"] as const;

// Status satu pembayaran (subscription_payments).
export const PAYMENT_STATUSES = ["PENDING", "ACCEPTED", "REJECTED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Menunggu konfirmasi",
  ACCEPTED: "Diterima",
  REJECTED: "Ditolak",
};

// Bukti transfer: gambar/PDF maksimal 3 MB.
export const PROOF_MAX_BYTES = 3 * 1024 * 1024;
export const PROOF_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;

// Periode paket yang dijual. Harga tiap periode diatur di Pengaturan.
export const PLAN_MONTHS = [1, 6, 12] as const;
export type PlanMonths = (typeof PLAN_MONTHS)[number];

export const PLAN_LABELS: Record<PlanMonths, string> = {
  1: "1 bulan",
  6: "6 bulan",
  12: "1 tahun",
};

// Status akses usaha (turunan, lib/subscription-access.ts).
export const TENANT_ACCESS_LABELS: Record<TenantAccessStatus, string> = {
  TRIAL: "Masa gratis",
  ACTIVE: "Langganan aktif",
  EXPIRED: "Langganan habis",
};
