// Query database modul Example. Hasilnya DTO yang aman dikirim ke komponen.
//
// [multi-tenant:start]
// Pemanggil WAJIB sudah mengecek izin (requireTenant("example:view")) sebelum
// memakai fungsi di sini. Setiap query menyaring tenantScope() (data usaha lain tidak pernah terbaca).
// [multi-tenant:end]
// [single-tenant] // Pemanggil WAJIB sudah mengecek izin (requirePermission("example:view")) sebelum
// [single-tenant] // memakai fungsi di sini.
// `await io()` di awal setiap fungsi: lihat penjelasan di features/users/queries.ts.

import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { io } from "next/cache";

import { actorDisplay } from "@/lib/actor";
import { tenantScope } from "@/lib/auth/tenant-scope"; // [multi-tenant]
import { db } from "@/lib/db";
import { examples, users } from "@/lib/db/schema";
import type { ExampleCategory, ExampleStatus } from "./constants";
import type { ExampleFilters } from "./schemas";

// Pembuat & pengubah terakhir (halaman detail). Alias karena tabel users di-join dua kali.
const creator = alias(users, "creator");
const updater = alias(users, "updater");

const COLUMNS = {
  id: examples.id,
  number: examples.number,
  name: examples.name,
  category: examples.category,
  status: examples.status,
  amount: examples.amount,
  quantity: examples.quantity,
  dueDate: examples.dueDate,
  contactPhone: examples.contactPhone,
  isPriority: examples.isPriority,
  notes: examples.notes,

  isActive: examples.isActive,
  createdAt: examples.createdAt,
  updatedAt: examples.updatedAt,
};

function selectExamples() {
  return db.select(COLUMNS).from(examples);
}

type Row = Awaited<ReturnType<typeof selectExamples>>[number];

// Nilai enum dijamin CHECK constraint di database.
function toExample(row: Row) {
  return {
    ...row,
    category: row.category as ExampleCategory,
    status: row.status as ExampleStatus,
  };
}

export type ExampleItem = ReturnType<typeof toExample>;

// [multi-tenant:start]
export async function listExamples(tenantId: string, filters: ExampleFilters): Promise<ExampleItem[]> {
  // [multi-tenant:end]
  // [single-tenant] export async function listExamples(filters: ExampleFilters): Promise<ExampleItem[]> {
  await io();
  const rows = await selectExamples()
    .where(
      and(
        tenantScope(examples.tenantId, tenantId), // [multi-tenant]
        filters.category ? eq(examples.category, filters.category) : undefined,
        filters.status ? eq(examples.status, filters.status) : undefined,
        filters.active ? eq(examples.isActive, filters.active === "1") : undefined,
      ),
    )
    .orderBy(desc(examples.createdAt));
  return rows.map(toExample);
}

// Satu data, beserta pembuat & pengubah terakhir (actorDisplay: akun Superadmin tersamar).
// [multi-tenant:start]
export async function getExample(tenantId: string, id: string) {
  // [multi-tenant:end]
  // [single-tenant] export async function getExample(id: string) {
  await io();
  const [row] = await db
    .select({
      ...COLUMNS,
      creatorName: creator.fullName,
      creatorRole: creator.role,
      creatorActive: creator.isActive,
      updaterName: updater.fullName,
      updaterRole: updater.role,
      updaterActive: updater.isActive,
    })
    .from(examples)
    .leftJoin(creator, eq(examples.createdBy, creator.id))
    .leftJoin(updater, eq(examples.updatedBy, updater.id))
    .where(and(eq(examples.id, id), tenantScope(examples.tenantId, tenantId))) // [multi-tenant]
    // [single-tenant] .where(eq(examples.id, id))
    .limit(1);
  if (!row) return null;
  const { creatorName, creatorRole, creatorActive, updaterName, updaterRole, updaterActive, ...item } = row;
  return {
    ...toExample(item),
    createdByName: actorDisplay(creatorName, creatorRole, creatorActive),
    updatedByName: actorDisplay(updaterName, updaterRole, updaterActive),
  };
}

export type ExampleDetail = NonNullable<Awaited<ReturnType<typeof getExample>>>;
