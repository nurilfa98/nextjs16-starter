// [multi-tenant] Seluruh file ini khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Pengaturan platform (satu baris, id "default"): kontak admin, QRIS statis,
// masa gratis, diskon paket. Rekening bank: features/settings/queries.ts.
// Di lib/ karena dibaca features/tenants (masa gratis usaha baru) dan
// features/subscriptions. Diubah admin platform lewat
// features/settings/actions.ts.

import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { platformSettings } from "@/lib/db/schema";

export const PLATFORM_SETTINGS_ID = "default";

export type PlatformSettings = {
  adminPhone: string | null;
  qrisImageKey: string | null;
  freeDays: number;
  discount6: number; // persen, paket 6 bulan
  discount12: number; // persen, paket 1 tahun
};

const DEFAULTS: PlatformSettings = {
  adminPhone: null,
  qrisImageKey: null,
  freeDays: 30,
  discount6: 10,
  discount12: 20,
};

// Baris dibuat saat admin platform pertama kali menyimpan Pengaturan; sebelum itu
// (atau bila hilang) memakai nilai bawaan agar login tetap berjalan.
export async function getPlatformSettings(): Promise<PlatformSettings> {
  const [row] = await db
    .select({
      adminPhone: platformSettings.adminPhone,
      qrisImageKey: platformSettings.qrisImageKey,
      freeDays: platformSettings.freeDays,
      discount6: platformSettings.discount6,
      discount12: platformSettings.discount12,
    })
    .from(platformSettings)
    .where(eq(platformSettings.id, PLATFORM_SETTINGS_ID))
    .limit(1);
  return row ?? DEFAULTS;
}
