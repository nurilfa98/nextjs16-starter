// [multi-tenant] Seluruh file ini khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Syarat WHERE "baris ini milik usaha X" untuk tabel yang punya kolom tenant_id.
// Isolasi antarusaha: SETIAP query ke tabel bisnis wajib memakainya.
//
// Dua cara pakai:
//
// 1. Fitur bisnis milik SATU usaha (cara utama): ambil tenantId dari
//    requireTenant() lalu saring eksplisit.
//
//        const { tenantId } = await requireTenant("product:view");
//        db.select().from(products).where(tenantScope(products.tenantId, tenantId));
//
// 2. Fitur yang juga melayani lingkup platform (Pengguna, Audit Log): query
//    memanggil currentTenantScope(), yang membaca usaha yang sedang dibuka dari
//    sesi (cache DAL, tanpa query tambahan). Aman secara bawaan: pemanggil
//    (halaman/action) tidak bisa lupa menyaring.
//
// Arti nilainya:
// - tenantId terisi = baris milik usaha itu.
// - tenantId null   = lingkup platform (tenant_id kosong, mis. akun admin platform
//   atau audit log tingkat platform). Tanpa sesi login pun hasilnya lingkup ini
//   (paling sempit), jadi gagal ke arah aman.
// - Mode "single": tidak menyaring apa pun (undefined diabaikan oleh and()).
//
// tenantId TIDAK PERNAH diambil dari input browser.

import "server-only";
import { eq, isNull, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { IS_MULTI_TENANT } from "@/lib/tenancy";
import { getCurrentUser } from "./dal";

export function tenantScope(column: PgColumn, tenantId: string | null): SQL | undefined {
  if (!IS_MULTI_TENANT) return undefined;
  return tenantId ? eq(column, tenantId) : isNull(column);
}

export async function currentTenantScope(column: PgColumn): Promise<SQL | undefined> {
  if (!IS_MULTI_TENANT) return undefined;
  const user = await getCurrentUser();
  return tenantScope(column, user?.activeTenant?.id ?? null);
}
