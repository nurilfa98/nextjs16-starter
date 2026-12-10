// Logika bisnis pengguna yang dipakai lebih dari satu Server Action, dipisah
// dari actions.ts agar actions tetap berisi alur: validasi → otorisasi →
// simpan + audit. File ini tidak mengecek permission; pemanggil yang wajib.

import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { currentTenantScope } from "@/lib/auth/tenant-scope"; // [multi-tenant]

// Tipe `tx` di dalam db.transaction(async (tx) => ...)
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Apakah setelah `targetId` dinonaktifkan/diturunkan rolenya masih ada
// pengelola aktif lain (ADMIN atau SUPERADMIN)? Baris pengelola dikunci (FOR
// UPDATE) sampai transaksi selesai, sehingga dua pengelola yang saling menonaktifkan
// bersamaan tidak bisa sama-sama lolos dan meninggalkan aplikasi tanpa pengelola.
// [multi-tenant:start]
//
// Mode multi tenant: yang dihitung hanya pengelola di usaha yang sama dengan
// target (currentTenantScope), jadi setiap usaha wajib punya minimal satu ADMIN aktif.
// [multi-tenant:end]
export async function hasOtherActiveAdmin(tx: Transaction, targetId: string) {
  const inTenant = await currentTenantScope(users.tenantId); // [multi-tenant]
  const admins = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        inArray(users.role, ["SUPERADMIN", "ADMIN"]),
        eq(users.isActive, true),
        inTenant, // [multi-tenant]
      ),
    )
    .for("update");
  return admins.some((admin) => admin.id !== targetId);
}
