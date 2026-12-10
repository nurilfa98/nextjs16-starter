// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Notifikasi WhatsApp ke admin usaha: hasil pemeriksaan pembayaran oleh admin
// platform (lunas, kurang bayar, ditolak) dan pengingat masa berakhir. Dikirim ke
// semua ADMIN aktif usaha yang punya nomor; gagal kirim tidak membatalkan keputusan
// admin platform (sendWhatsApp tidak melempar error). Terkirim hanya bila
// FONNTE_TOKEN terisi (lib/whatsapp.ts).

import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { PRODUCT_NAME } from "@/lib/brand";
import { formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { tenants, users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { formatRupiah } from "@/lib/format";
import { sendWhatsApp } from "@/lib/whatsapp";

export type PaymentOutcome =
  | { kind: "paid"; until: Date }
  | { kind: "underpaid"; received: number; remaining: number; price: number }
  | { kind: "rejected"; reason: string };

export async function notifyAdminsOfPaymentOutcome(tenantId: string, outcome: PaymentOutcome) {
  await sendToTenantAdmins(tenantId, (adminName, tenantName, url) => outcomeText(adminName, tenantName, outcome, url));
}

// Kirim ke semua ADMIN aktif usaha yang punya nomor WhatsApp.
export async function sendToTenantAdmins(
  tenantId: string,
  text: (adminName: string, tenantName: string, url: string) => string,
) {
  const [tenant] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  if (!tenant) return;

  const admins = await db
    .select({ fullName: users.fullName, phone: users.phoneNumber })
    .from(users)
    .where(
      and(
        eq(users.tenantId, tenantId),
        eq(users.role, "ADMIN"),
        eq(users.isActive, true),
        isNotNull(users.phoneNumber),
      ),
    );

  const url = new URL("/subscription", env.NEXT_PUBLIC_APP_URL).toString();
  for (const admin of admins) {
    if (!admin.phone) continue;
    await sendWhatsApp({ to: admin.phone, text: text(admin.fullName, tenant.name, url) });
  }
}

export function outcomeText(adminName: string, tenantName: string, outcome: PaymentOutcome, url: string) {
  const lines =
    outcome.kind === "paid"
      ? [
          `Halo ${adminName}, pembayaran langganan ${PRODUCT_NAME} untuk ${tenantName} sudah kami terima.`,
          `Masa aktif diperpanjang sampai ${formatDate(outcome.until)}. Terima kasih sudah berlangganan.`,
        ]
      : outcome.kind === "underpaid"
        ? [
            `Halo ${adminName}, pembayaran ${formatRupiah(outcome.received)} untuk ${tenantName} sudah kami terima.`,
            `Masih kurang ${formatRupiah(outcome.remaining)} dari tagihan ${formatRupiah(outcome.price)}. Silakan transfer kekurangannya dan kirim buktinya di menu Langganan.`,
          ]
        : [
            `Halo ${adminName}, bukti pembayaran untuk ${tenantName} belum bisa kami terima.`,
            `Alasan: ${outcome.reason}. Silakan periksa kembali lalu kirim ulang buktinya di menu Langganan.`,
          ];
  return [...lines, "", url].join("\n");
}
