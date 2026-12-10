// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Pengingat WhatsApp masa gratis/langganan: H-3 dan H-1 sebelum
// `tenants.subscription_until`, dikirim ke semua ADMIN aktif usaha yang punya nomor
// WhatsApp. Dijalankan harian sebagai salah satu tugas /api/cron/cleanup.
//
// Anti-dobel: `tenants.last_reminder_key` menyimpan "<tanggal berakhir>:<H->"
// terakhir yang sudah dikirim; bila cron berjalan dua kali sehari, usaha yang
// sama tidak dikirimi lagi. Setelah diperpanjang, tanggal berakhir berubah
// sehingga pengingat periode berikutnya tetap terkirim.

import "server-only";
import { and, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { PRODUCT_NAME } from "@/lib/brand";
import { formatDate, zonedDateString } from "@/lib/dates";
import { db } from "@/lib/db";
import { tenants, users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { addDays } from "@/lib/subscription-access";
import { sendWhatsApp } from "@/lib/whatsapp";

export const REMINDER_OFFSETS = [3, 1] as const; // H-3, H-1

export type ReminderResult = { tenantId: string; tenantName: string; daysLeft: number; sent: number };

export async function sendSubscriptionReminders(now = new Date()): Promise<ReminderResult[]> {
  const maxOffset = Math.max(...REMINDER_OFFSETS);
  // Tanggal kalender (zona waktu aplikasi) → H- yang cocok hari ini.
  const targets = new Map(REMINDER_OFFSETS.map((offset) => [zonedDateString(addDays(now, offset)), offset]));

  const candidates = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      subscriptionUntil: tenants.subscriptionUntil,
      lastReminderKey: tenants.lastReminderKey,
    })
    .from(tenants)
    .where(
      and(
        eq(tenants.isActive, true),
        gte(tenants.subscriptionUntil, now),
        lte(tenants.subscriptionUntil, addDays(now, maxOffset + 1)),
      ),
    );

  const due = candidates.flatMap((tenant) => {
    const untilDate = zonedDateString(tenant.subscriptionUntil);
    const offset = targets.get(untilDate);
    if (offset === undefined) return [];
    const key = `${untilDate}:${offset}`;
    return tenant.lastReminderKey === key ? [] : [{ ...tenant, offset, key }];
  });
  if (due.length === 0) return [];

  const admins = await db
    .select({ tenantId: users.tenantId, fullName: users.fullName, phone: users.phoneNumber })
    .from(users)
    .where(
      and(
        inArray(
          users.tenantId,
          due.map((tenant) => tenant.id),
        ),
        eq(users.role, "ADMIN"),
        eq(users.isActive, true),
        isNotNull(users.phoneNumber),
      ),
    );

  const results: ReminderResult[] = [];
  for (const tenant of due) {
    let sent = 0;
    for (const admin of admins.filter((a) => a.tenantId === tenant.id && a.phone)) {
      const ok = await sendWhatsApp({
        to: admin.phone!,
        text: reminderText({
          adminName: admin.fullName,
          tenantName: tenant.name,
          until: tenant.subscriptionUntil,
          daysLeft: tenant.offset,
        }),
      });
      if (ok) sent += 1;
    }
    // Tandai sudah diproses walau tidak ada admin ber-WA, agar tidak dicoba terus.
    await db.update(tenants).set({ lastReminderKey: tenant.key }).where(eq(tenants.id, tenant.id));
    results.push({ tenantId: tenant.id, tenantName: tenant.name, daysLeft: tenant.offset, sent });
  }
  return results;
}

export function reminderText({
  adminName,
  tenantName,
  until,
  daysLeft,
}: {
  adminName: string;
  tenantName: string;
  until: Date;
  daysLeft: number;
}) {
  const url = new URL("/subscription", env.NEXT_PUBLIC_APP_URL).toString();
  return [
    `Halo ${adminName}, masa aktif ${PRODUCT_NAME} untuk ${tenantName} berakhir ${formatDate(until)} (${daysLeft} hari lagi).`,
    "",
    "Agar aplikasi tetap bisa dipakai semua pengguna, pilih paket langganan dan lakukan pembayaran di menu Langganan:",
    url,
    "",
    "Perpanjangan dihitung dari tanggal berakhir, jadi membayar lebih awal tidak merugikan. Terima kasih.",
  ].join("\n");
}
