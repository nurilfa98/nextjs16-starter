// Pencatat audit log. Dipakai oleh SEMUA fitur (auth, users, dst), karena itu
// letaknya di lib/, bukan di features/. Folder features/audit berisi halaman
// untuk MELIHAT log (khusus yang punya permission audit:view).
//
// Aturan pakai:
// - Panggil SETELAH aksi berhasil, dengan data sebelum (oldValues) dan
//   sesudah (newValues) perubahan.
// - Jangan simpan data rahasia (password, token) di oldValues/newValues.
// - Untuk perubahan data penting, kirim `tx` agar log ikut transaksi yang sama:
//   kalau perubahan gagal/di-rollback, log-nya juga batal.
//
//     await db.transaction(async (tx) => {
//       await tx.update(users).set({ isActive: false }).where(eq(users.id, id));
//       await logAudit({ userId: actor.id, action: "USER_DEACTIVATED", entityName: "users", entityId: id }, tx);
//     });
//
// Referensi: https://orm.drizzle.team/docs/transactions

import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, users } from "@/lib/db/schema";

// Daftar aksi audit. Format: <ENTITAS>_<AKSI> KAPITAL, supaya penamaan konsisten dan
// mudah difilter di halaman audit. Tambahkan seiring fitur bertambah (dan daftarkan
// labelnya di features/audit/constants.ts; `satisfies` di sana menolak aksi tanpa label).
export const AUDIT_ACTION_CODES = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "LOGOUT",
  "SESSION_REVOKED",
  "PASSWORD_CHANGED",
  "USER_CREATED",
  "USER_UPDATED",
  "USER_ACTIVATED",
  "USER_DEACTIVATED",
  "USER_PASSWORD_RESET",
  "TENANT_CREATED", // [multi-tenant]
  "TENANT_UPDATED", // [multi-tenant]
  "TENANT_ACTIVATED", // [multi-tenant]
  "TENANT_DEACTIVATED", // [multi-tenant]
  "SUBSCRIPTION_CLAIMED", // [multi-tenant]
  "SUBSCRIPTION_PAYMENT_ACCEPTED", // [multi-tenant]
  "SUBSCRIPTION_PAYMENT_REJECTED", // [multi-tenant]
  "SUBSCRIPTION_RECORDED", // [multi-tenant]
  "PLAN_PRICES_UPDATED", // [multi-tenant]
  "TENANT_PRICES_UPDATED", // [multi-tenant]
  "SETTINGS_UPDATED", // [multi-tenant]
  // [example:start]
  "EXAMPLE_CREATED",
  "EXAMPLE_UPDATED",
  "EXAMPLE_DELETED",
  "EXAMPLE_ACTIVATED",
  "EXAMPLE_DEACTIVATED",
  "EXAMPLE_SALE_CREATED",
  "EXAMPLE_SALE_UPDATED",
  "EXAMPLE_SALE_FINALIZED",
  "EXAMPLE_SALE_CANCELLED",
  "EXAMPLE_SALE_DELETED",
  // [example:end]
  // [gen:audit-actions]
] as const;

export type AuditAction = (typeof AUDIT_ACTION_CODES)[number];

type AuditEntry = {
  userId: string | null; // pelaku
  action: AuditAction;
  entityName: string; // nama tabel yang terdampak, misal "users"
  entityId: string; // id baris yang terdampak
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  ipAddress?: string | null;
  // [multi-tenant:start]
  // Usaha asal aktivitas. Bila kosong, diambil dari usaha pelaku (users.tenant_id).
  // Akun platform yang bekerja DI DALAM sebuah usaha mengisinya dengan usaha yang
  // dibuka (user.activeTenant.id), karena akunnya sendiri tidak terikat usaha.
  tenantId?: string | null;
  // [multi-tenant:end]
};

// Tipe `tx` di dalam db.transaction(async (tx) => ...)
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Aktivitas akun SUPERADMIN tidak dicatat sama sekali: tidak ketika superadmin
// yang melakukan aksi (pelaku), dan tidak ketika akun superadmin yang menjadi
// sasaran aksi (misalnya percobaan login ke akun itu, entityId = akun superadmin).
// Pengecekan di sini, bukan di setiap pemanggil, supaya tidak ada yang terlewat.
export async function logAudit(entry: AuditEntry, tx: typeof db | Transaction = db) {
  const involved = await involvedUsers(entry, tx);
  if (involved.some((row) => row.role === "SUPERADMIN")) return;
  await tx.insert(auditLogs).values({
    ...entry,
    tenantId: entry.tenantId ?? involved.find((row) => row.id === entry.userId)?.tenantId ?? null, // [multi-tenant]
  });
}

// Pelaku dan (bila sasarannya akun pengguna) akun yang terdampak.
async function involvedUsers(entry: AuditEntry, tx: typeof db | Transaction) {
  const ids = [entry.userId, entry.entityName === "users" ? entry.entityId : null].filter((id): id is string => !!id);
  if (ids.length === 0) return [];
  return tx
    .select({
      id: users.id,
      role: users.role,
      tenantId: users.tenantId, // [multi-tenant]
    })
    .from(users)
    .where(inArray(users.id, ids));
}
