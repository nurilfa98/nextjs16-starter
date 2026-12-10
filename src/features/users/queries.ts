// Query database untuk halaman Pengguna. Hasilnya berupa DTO tanpa
// password_hash, aman dikirim ke komponen.
//
// Pemanggil WAJIB sudah mengecek permission (requirePermission("user:view"))
// sebelum memakai fungsi di sini. Pengguna tidak pernah dihapus, hanya
// dinonaktifkan (is_active).
//
// Kenapa setiap fungsi diawali `await io()`?
// Driver postgres.js memanggil Math.random() saat membuka koneksi. Saat
// prerender (dev & prefetch), hasil getCurrentUser() bisa sudah ada di cache
// sehingga query di sini ikut berjalan, lalu Next.js menolak Math.random()
// ("encountered the unstable value Math.random()"). io() menandai bahwa
// setelah baris ini ada operasi I/O: saat prerender ia berhenti (fallback
// <Suspense> yang tampil), saat request biasa langsung lanjut.
//
// Referensi:
// - https://orm.drizzle.team/docs/operators (eq, and, ne)
// - node_modules/next/dist/docs/01-app/03-api-reference/04-functions/io.md
// - node_modules/next/dist/docs/01-app/02-guides/data-security.md

import "server-only";
import { and, asc, eq, ne, not, type SQL } from "drizzle-orm";
import { io } from "next/cache";
import { isRole, type Role } from "@/lib/auth/roles";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { currentTenantScope } from "@/lib/auth/tenant-scope"; // [multi-tenant]
import type { UserStatus } from "./constants";
import type { UserFilters } from "./schemas";

export type UserListItem = {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
};

export type UserDetail = UserListItem & {
  createdAt: Date;
};

const listColumns = {
  id: users.id,
  fullName: users.fullName,
  email: users.email,
  phoneNumber: users.phoneNumber,
  role: users.role,
  isActive: users.isActive,
  mustChangePassword: users.mustChangePassword,
};

// Akun SUPERADMIN bersifat privat: TIDAK ikut daftar maupun detail pengguna, untuk
// siapa pun (termasuk superadmin sendiri). Profil pribadinya tetap bisa dibuka
// lewat getOwnProfile().
const hideSuperadmin = ne(users.role, "SUPERADMIN");

// Filter role dan status dari URL (halaman /users). Pencarian nama/email
// berjalan di browser (components/data-table), jadi tidak di sini.
// [multi-tenant:start]
//
// Mode multi tenant: daftar otomatis dibatasi ke usaha yang sedang dibuka
// (atau akun platform bila belum membuka usaha), lewat currentTenantScope().
// [multi-tenant:end]
export async function listUsers(filters: UserFilters): Promise<UserListItem[]> {
  await io();
  const inTenant = await currentTenantScope(users.tenantId); // [multi-tenant]

  const rows = await db
    .select(listColumns)
    .from(users)
    .where(
      and(
        hideSuperadmin,
        inTenant, // [multi-tenant]
        filters.role ? eq(users.role, filters.role) : undefined,
        filters.status ? statusCondition(filters.status) : undefined,
      ),
    )
    .orderBy(asc(users.fullName));

  return rows.flatMap(toListItem);
}

export async function getUserDetail(id: string): Promise<UserDetail | null> {
  await io(); // [multi-tenant]
  const inTenant = await currentTenantScope(users.tenantId); // [multi-tenant]
  return findUserDetail(
    and(
      eq(users.id, id),
      hideSuperadmin,
      inTenant, // [multi-tenant]
    ),
  );
}

// Akun milik sendiri (halaman & action Profil). Boleh juga untuk akun superadmin.
export async function getOwnProfile(userId: string): Promise<UserDetail | null> {
  return findUserDetail(eq(users.id, userId));
}

async function findUserDetail(where: SQL | undefined): Promise<UserDetail | null> {
  await io();
  const [row] = await db
    .select({ ...listColumns, createdAt: users.createdAt })
    .from(users)
    .where(where)
    .limit(1);

  const [item] = row ? toListItem(row) : [];
  return item && row ? { ...item, createdAt: row.createdAt } : null;
}

// Baris dengan role yang tidak dikenal (data rusak) dilewati, bukan error:
// CHECK constraint di database seharusnya mencegahnya.
function toListItem<T extends Omit<UserListItem, "role"> & { role: string }>(row: T): (T & { role: Role })[] {
  return isRole(row.role) ? [{ ...row, role: row.role }] : [];
}

// Sama dengan urutan StatusBadge (user-badges.tsx): nonaktif menang atas
// "menunggu login".
function statusCondition(status: UserStatus) {
  switch (status) {
    case "INACTIVE":
      return not(users.isActive);
    case "PENDING_LOGIN":
      return and(eq(users.isActive, true), eq(users.mustChangePassword, true));
    case "ACTIVE":
      return and(eq(users.isActive, true), eq(users.mustChangePassword, false));
  }
}
