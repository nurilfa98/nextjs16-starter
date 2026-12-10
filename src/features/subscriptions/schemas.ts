// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Skema validasi fitur langganan: input action (dari browser, wajib divalidasi
// ulang) dan filter daftar tagihan (URL).

import { z } from "zod";
import { idParam, parseParam, type SearchParams } from "@/lib/filters";
import { integerField, rupiahField } from "@/lib/validation";
import { PLAN_MONTHS, SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "./constants";

// "6" dari form/select → 6, dan harus salah satu dari PLAN_MONTHS.
export const planMonthsSchema = z.coerce
  .number()
  .int()
  .refine((value): value is (typeof PLAN_MONTHS)[number] => (PLAN_MONTHS as readonly number[]).includes(value), {
    message: "Pilih paket",
  });

export const subscriptionIdSchema = z.string().min(1).max(36);
export const paymentIdSchema = z.string().min(1).max(36);

const note = z
  .string()
  .trim()
  .max(255, "Catatan maksimal 255 karakter")
  .transform((value) => value || null);

// Admin usaha klik "Saya sudah bayar": paket yang dipilih (tagihan baru) ATAU id
// tagihan kurang bayar yang dilengkapi, + catatan opsional (bank pengirim, jam
// transfer). Bukti (file) divalidasi di action.
export const claimPaymentSchema = z.object({
  months: planMonthsSchema.optional(),
  subscriptionId: subscriptionIdSchema.optional(),
  note,
});

// Admin platform menerima pembayaran: nominal yang benar-benar masuk (wajib > 0)
// + keterangan opsional (referensi transfer).
export const acceptPaymentSchema = z.object({
  paymentId: paymentIdSchema,
  amountReceived: rupiahField("Nominal diterima", { min: 1 }),
  note,
});

// Admin platform menolak satu pembayaran: alasan WAJIB, tampil ke admin usaha.
export const rejectPaymentSchema = z.object({
  paymentId: paymentIdSchema,
  reason: z.string().trim().min(5, "Tulis alasan penolakan (minimal 5 karakter)").max(255),
});

// Admin platform mencatat pembayaran langsung atas nama usaha (admin usaha bayar
// tunai/transfer saat kunjungan): langsung lunas.
export const recordSubscriptionSchema = z.object({
  tenantId: idParam,
  months: planMonthsSchema,
  note,
});

// Harga paket standar (Pengaturan platform): harga per bulan (0 = belum dijual)
// + diskon 6 bulan & 1 tahun. Harga 6 bulan & 1 tahun dihitung otomatis (pricing.ts).
export const planPricingSchema = z.object({
  monthlyPrice: rupiahField("Harga per bulan"),
  discount6: integerField("Diskon 6 bulan", { min: 0, max: 90 }),
  discount12: integerField("Diskon 1 tahun", { min: 0, max: 90 }),
});

// Harga khusus per usaha, pola sama dengan harga paket standar.
export const tenantPlanPricesSchema = z.object({
  tenantId: idParam,
  monthlyPrice: rupiahField("Harga per bulan", { min: 1 }),
  discount6: integerField("Diskon 6 bulan", { min: 0, max: 90 }),
  discount12: integerField("Diskon 1 tahun", { min: 0, max: 90 }),
  note,
});

// ---------------------------------------------------------------------------
// Filter daftar tagihan (URL: ?status=&tenantId=)
// ---------------------------------------------------------------------------

export type SubscriptionFilters = {
  status?: SubscriptionStatus;
  tenantId?: string; // hanya halaman Tagihan (admin platform)
};

export function parseSubscriptionFilters(
  params: SearchParams,
  { allowTenant }: { allowTenant: boolean },
): SubscriptionFilters {
  return {
    status: parseParam(z.enum(SUBSCRIPTION_STATUSES), params.status),
    tenantId: allowTenant ? parseParam(idParam, params.tenantId) : undefined,
  };
}
