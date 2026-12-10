// Query database modul Example Penjualan (header + baris barang).
//
// [multi-tenant:start]
// Pemanggil WAJIB sudah mengecek izin (requireTenant("example-sale:view")) sebelum memakai
// fungsi di sini. Setiap query menyaring tenantScope() (data usaha lain tidak pernah terbaca).
// [multi-tenant:end]
// [single-tenant] // Pemanggil WAJIB sudah mengecek izin (requirePermission("example-sale:view")) sebelum
// [single-tenant] // memakai fungsi di sini.
// `await io()` di awal setiap fungsi: lihat penjelasan di features/users/queries.ts.

import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { io } from "next/cache";
import { actorDisplay } from "@/lib/actor";
import { tenantScope } from "@/lib/auth/tenant-scope"; // [multi-tenant]
import { db } from "@/lib/db";
import { exampleSaleItems, exampleSales, examples, users } from "@/lib/db/schema";
import type { ExampleSaleStatus } from "./constants";
import type { ExampleSaleFilters } from "./schemas";

const COLUMNS = {
  id: exampleSales.id,
  number: exampleSales.number,
  saleDate: exampleSales.saleDate,
  customerName: exampleSales.customerName,
  status: exampleSales.status,
  total: exampleSales.total,
};

export async function listExampleSales(
  tenantId: string, // [multi-tenant]
  filters: ExampleSaleFilters,
) {
  await io();
  const rows = await db
    .select(COLUMNS)
    .from(exampleSales)
    .where(
      and(
        tenantScope(exampleSales.tenantId, tenantId), // [multi-tenant]
        gte(exampleSales.saleDate, `${filters.month}-01`),
        lt(exampleSales.saleDate, firstDayOfNextMonth(filters.month)),
        filters.status ? eq(exampleSales.status, filters.status) : undefined,
      ),
    )
    .orderBy(desc(exampleSales.saleDate), desc(exampleSales.createdAt));
  // Status dijamin CHECK constraint di database.
  return rows.map((row) => ({ ...row, status: row.status as ExampleSaleStatus }));
}

export type ExampleSaleListItem = Awaited<ReturnType<typeof listExampleSales>>[number];

// Pelaku setiap tahap. Alias karena tabel users di-join beberapa kali.
const creator = alias(users, "creator");
const updater = alias(users, "updater");
const finalizer = alias(users, "finalizer");
const canceller = alias(users, "canceller");

// Satu transaksi beserta baris barang dan riwayat pelakunya.
export async function getExampleSale(
  tenantId: string, // [multi-tenant]
  id: string,
) {
  await io();
  const [row] = await db
    .select({
      ...COLUMNS,
      notes: exampleSales.notes,
      createdAt: exampleSales.createdAt,
      updatedAt: exampleSales.updatedAt,
      finalizedAt: exampleSales.finalizedAt,
      cancelledAt: exampleSales.cancelledAt,
      cancelReason: exampleSales.cancelReason,
      creator: { name: creator.fullName, role: creator.role, isActive: creator.isActive },
      updater: { name: updater.fullName, role: updater.role, isActive: updater.isActive },
      finalizer: { name: finalizer.fullName, role: finalizer.role, isActive: finalizer.isActive },
      canceller: { name: canceller.fullName, role: canceller.role, isActive: canceller.isActive },
    })
    .from(exampleSales)
    .leftJoin(creator, eq(exampleSales.createdBy, creator.id))
    .leftJoin(updater, eq(exampleSales.updatedBy, updater.id))
    .leftJoin(finalizer, eq(exampleSales.finalizedBy, finalizer.id))
    .leftJoin(canceller, eq(exampleSales.cancelledBy, canceller.id))
    .where(
      and(
        eq(exampleSales.id, id),
        tenantScope(exampleSales.tenantId, tenantId), // [multi-tenant]
      ),
    )
    .limit(1);
  if (!row) return null;

  const items = await db
    .select({
      id: exampleSaleItems.id,
      exampleId: exampleSaleItems.exampleId,
      itemName: exampleSaleItems.itemName,
      quantity: exampleSaleItems.quantity,
      unitPrice: exampleSaleItems.unitPrice,
    })
    .from(exampleSaleItems)
    .where(eq(exampleSaleItems.exampleSaleId, row.id))
    .orderBy(asc(exampleSaleItems.position));

  const { creator: createdBy, updater: updatedBy, finalizer: finalizedBy, canceller: cancelledBy, ...sale } = row;
  return {
    ...sale,
    status: sale.status as ExampleSaleStatus,
    items,
    createdByName: toActor(createdBy),
    updatedByName: toActor(updatedBy),
    finalizedByName: toActor(finalizedBy),
    cancelledByName: toActor(cancelledBy),
  };
}

export type ExampleSaleDetail = NonNullable<Awaited<ReturnType<typeof getExampleSale>>>;

// Pilihan barang untuk SearchSelect: data Example yang aktif, ditambah yang sudah tersimpan di
// draf ini (`currentIds`) walau kini nonaktif. `price` mengisi harga otomatis saat dipilih.
export async function listSaleItemOptions(
  tenantId: string, // [multi-tenant]
  currentIds: string[] = [],
) {
  await io();
  return db
    .select({ value: examples.id, label: examples.name, price: examples.amount })
    .from(examples)
    .where(
      and(
        tenantScope(examples.tenantId, tenantId), // [multi-tenant]
        or(eq(examples.isActive, true), currentIds.length ? inArray(examples.id, currentIds) : undefined),
      ),
    )
    .orderBy(asc(examples.name));
}

export type SaleItemOption = Awaited<ReturnType<typeof listSaleItemOptions>>[number];

function toActor(user: { name: string; role: string; isActive: boolean } | null) {
  return user ? actorDisplay(user.name, user.role, user.isActive) : null;
}

// "2026-12" → "2027-01-01".
function firstDayOfNextMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  return number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, "0")}-01`;
}
