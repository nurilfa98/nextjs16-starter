// [multi-tenant] Seluruh file ini khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Menentukan "usaha mana yang sedang dibuka" untuk satu user, beserta status
// langganannya. Dipanggil oleh loadCurrentUser() di lib/auth/dal.ts, SATU kali
// per request (hasilnya ikut cache DAL).
//
// - SUPERADMIN (admin platform): usaha dari cookie (active-tenant.ts)
//   bila ada dan masih ada di database; tanpa itu mereka berada di "konteks
//   platform" (halaman kartu usaha /tenants). Usaha nonaktif atau yang langganannya
//   habis tetap boleh dibuka untuk dikelola.
// - Pengguna usaha (ADMIN, USER): selalu usaha miliknya (users.tenant_id). Cookie
//   diabaikan. Ditolak (`blocked`) bila usahanya dinonaktifkan (INACTIVE),
//   atau langganannya habis (EXPIRED) dan ia bukan ADMIN: ADMIN
//   tetap masuk, tetapi hanya halaman Langganan yang terbuka (verifySession).
// - Akun usaha tanpa tenant_id (data rusak) = ditolak.

import "server-only";
import { and, eq, exists, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { subscriptions, tenants } from "@/lib/db/schema";
import { getTenantAccess, type TenantAccess } from "@/lib/subscription-access";
import { IS_MULTI_TENANT } from "@/lib/tenancy";
import { isSuperadmin, type Role } from "./roles";

export type ActiveTenant = { id: string; name: string; isActive: boolean; access: TenantAccess };

export type TenantContext = {
  activeTenant: ActiveTenant | null;
  // true = akun platform yang belum membuka usaha apa pun.
  platformContext: boolean;
};

// Alasan akun usaha ditolak masuk (pesan di form login dan sesi yang berakhir).
export type TenantBlocked = { blocked: "INACTIVE" | "EXPIRED" };

export function isTenantBlocked(result: TenantContext | TenantBlocked): result is TenantBlocked {
  return "blocked" in result;
}

export async function resolveTenantContext(
  user: { role: Role; tenantId: string | null },
  activeTenantCookie: string | null,
): Promise<TenantContext | TenantBlocked> {
  if (!IS_MULTI_TENANT) return { activeTenant: null, platformContext: false };

  if (isSuperadmin(user.role)) {
    const activeTenant = activeTenantCookie ? await findTenant(activeTenantCookie) : null;
    return { activeTenant, platformContext: activeTenant === null };
  }

  if (!user.tenantId) return { blocked: "INACTIVE" };
  const tenant = await findTenant(user.tenantId);
  if (!tenant?.isActive) return { blocked: "INACTIVE" };
  if (tenant.access.locked && user.role !== "ADMIN") return { blocked: "EXPIRED" };
  return { activeTenant: tenant, platformContext: false };
}

// Halaman yang boleh dibuka Admin usaha saat langganan habis (terkunci): kotak menu
// "/" (menu tampil dengan gembok), Langganan, Profil, Notifikasi, dan route API. Path
// dibaca dari header `x-pathname` yang dipasang proxy.ts; Server Action memakai path
// halaman tempat formnya berada.
const LOCKED_ALLOWED_EXACT = ["/"];
const LOCKED_ALLOWED_PREFIXES = ["/subscription", "/profile", "/notifications", "/api"];

export async function isPathAllowedWhenLocked() {
  const pathname = (await headers()).get("x-pathname") ?? "";
  return (
    LOCKED_ALLOWED_EXACT.includes(pathname) ||
    LOCKED_ALLOWED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}

// Subquery "usaha pernah punya tagihan lunas" (label masa gratis vs langganan aktif).
// Dipakai juga features/tenants dan features/subscriptions.
export const tenantHasPaid = sql<boolean>`${exists(
  db
    .select({ one: subscriptions.id })
    .from(subscriptions)
    .where(and(eq(subscriptions.tenantId, tenants.id), eq(subscriptions.status, "ACTIVE"))),
)}`;

async function findTenant(tenantId: string): Promise<ActiveTenant | null> {
  const [tenant] = await db
    .select({
      id: tenants.id,
      name: tenants.name,
      isActive: tenants.isActive,
      subscriptionUntil: tenants.subscriptionUntil,
      hasPaid: tenantHasPaid,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!tenant) return null;

  return {
    id: tenant.id,
    name: tenant.name,
    isActive: tenant.isActive,
    access: getTenantAccess({ subscriptionUntil: tenant.subscriptionUntil, hasPaid: tenant.hasPaid === true }),
  };
}
