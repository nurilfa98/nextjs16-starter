// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Query daftar & detail usaha. Hanya untuk akun platform: pemanggil WAJIB sudah
// mengecek `tenant:manage` (requirePermission) sebelum memakai fungsi di sini.
//
// `io()`: lihat catatan di features/users/queries.ts.

import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { io } from "next/cache";
import { tenantHasPaid } from "@/lib/auth/tenant-context";
import { db } from "@/lib/db";
import { tenants, users } from "@/lib/db/schema";
import { getTenantAccess, type TenantAccess } from "@/lib/subscription-access";

export type TenantListItem = {
  id: string;
  name: string;
  businessType: string | null;
  address: string | null;
  phoneNumber: string | null;
  isActive: boolean;
  createdAt: Date;
  // Status masa gratis/langganan (lib/subscription-access.ts).
  access: TenantAccess;
  // Jumlah akun milik usaha ini.
  userCount: number;
  // Nama ADMIN aktif usaha ini, untuk ditampilkan di kartu.
  adminNames: string[];
};

// Subquery per kolom agar satu query cukup untuk seluruh kartu.
//
// Kolom `users` yang ditulis LANGSUNG di template sql`` pada select satu tabel
// dirender drizzle tanpa nama tabel ("is_active" saja, padahal tenants juga
// punya kolom itu). Karena itu kolom dibungkus lagi dalam sql`` (nameOfUser) atau
// ditaruh di dalam and()/eq(): keduanya selalu dirender lengkap ("users"."...").
const usersOfTenant = eq(users.tenantId, tenants.id);
const activeAdminsOfTenant = and(usersOfTenant, eq(users.role, "ADMIN"), eq(users.isActive, true));
const nameOfUser = sql`${users.fullName}`;

const listColumns = {
  id: tenants.id,
  name: tenants.name,
  businessType: tenants.businessType,
  address: tenants.address,
  phoneNumber: tenants.phoneNumber,
  isActive: tenants.isActive,
  createdAt: tenants.createdAt,
  subscriptionUntil: tenants.subscriptionUntil,
  hasPaid: tenantHasPaid,
  userCount: sql<number>`(select count(*)::int from ${users} where ${usersOfTenant})`,
  adminNames: sql<string[]>`coalesce(
    (select array_agg(${nameOfUser} order by ${nameOfUser}) from ${users} where ${activeAdminsOfTenant}),
    '{}'
  )`,
};

export async function listTenants(): Promise<TenantListItem[]> {
  await io();
  const rows = await db.select(listColumns).from(tenants).orderBy(asc(tenants.name));
  return withAccess(rows);
}

export async function getTenantDetail(id: string): Promise<TenantListItem | null> {
  await io();
  const [row] = await db.select(listColumns).from(tenants).where(eq(tenants.id, id)).limit(1);
  return row ? ((await withAccess([row]))[0] ?? null) : null;
}

type TenantRow = Omit<TenantListItem, "access"> & { subscriptionUntil: Date; hasPaid: boolean };

// Menurunkan status akses (masa gratis/aktif/habis) dari subscription_until.
function withAccess(rows: TenantRow[]): TenantListItem[] {
  return rows.map(({ subscriptionUntil, hasPaid, ...row }) => ({
    ...row,
    access: getTenantAccess({ subscriptionUntil, hasPaid }),
  }));
}
