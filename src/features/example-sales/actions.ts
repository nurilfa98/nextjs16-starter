// Server Action modul Example Penjualan: acuan transaksi dengan baris barang dan status bertahap.
//
//   DRAFT      bebas diubah dan dihapus permanen; belum bernomor
//   FINAL      terkunci; nomor dokumen diambil saat final, jadi draf yang dihapus tidak
//              membuat nomor terlewat
//   CANCELLED  dari FINAL, wajib alasan; datanya tetap ada
//
// Setiap perubahan mengunci baris transaksinya dulu (lockSale, SELECT ... FOR UPDATE), lalu
// mengecek status. Dua orang yang menekan Finalkan bersamaan tidak menghasilkan dua nomor, dan
// draf yang baru saja difinalkan orang lain tidak bisa tertimpa.
//
// Nama barang disalin ke baris transaksi (item_name): mengganti nama data Example tidak
// mengubah transaksi lama. Total dihitung di server, tidak diterima dari browser.
//
// Aturan bisnis lain (stok cukup, harga minimal, dst) ditulis di saveExampleSale() setelah
// data barang dibaca; stok dikurangi saat FINAL dan dikembalikan saat CANCELLED, di transaksi
// database yang sama.

"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { diffValues, FORBIDDEN, fieldError, invalidInput } from "@/lib/action-helpers";
import { logAudit } from "@/lib/audit";
import { verifySession } from "@/lib/auth/dal";
import type { Permission } from "@/lib/auth/permissions";
import { can } from "@/lib/auth/permissions";
import { tenantScope } from "@/lib/auth/tenant-scope"; // [multi-tenant]
import { db } from "@/lib/db";
import { exampleSaleItems, exampleSales, examples } from "@/lib/db/schema";
import { nextDocumentNumber } from "@/lib/document-number";
import { getClientIp } from "@/lib/request";
import type { ActionResult } from "@/types/action-result";
import { cancelReasonSchema, exampleSaleIdSchema, exampleSaleSchema } from "./schemas";
import { saleTotal } from "./service";

const NOT_FOUND = { success: false, message: "Penjualan tidak ditemukan." } as const;
const NOT_DRAFT = {
  success: false,
  message: "Penjualan ini sudah bukan draf, jadi tidak bisa diubah. Muat ulang halaman.",
} as const;

export type SaveExampleSaleResult = { id: string; number: string | null };

// ---------------------------------------------------------------------------
// Simpan draf (tambah & ubah), sekaligus finalkan bila intent = "FINAL"
// ---------------------------------------------------------------------------

export async function saveExampleSale(formData: FormData): Promise<ActionResult<SaveExampleSaleResult>> {
  const rawId = formData.get("id");
  const saleId = rawId === null ? null : exampleSaleIdSchema.safeParse(rawId);
  if (saleId && !saleId.success) return NOT_FOUND;

  const parsed = exampleSaleSchema.safeParse({
    saleDate: formData.get("saleDate") ?? "",
    customerName: formData.get("customerName") ?? "",
    notes: formData.get("notes") ?? "",
    items: parseJson(formData.get("items")),
  });
  if (!parsed.success) return invalidInput(parsed.error);
  const finalize = formData.get("intent") === "FINAL";

  const actor = await getActor("example-sale:manage");
  if (!actor) return FORBIDDEN;

  const { items, ...header } = parsed.data;
  const ip = await getClientIp();

  const result = await db.transaction(async (tx): Promise<ActionResult<SaveExampleSaleResult>> => {
    const before = saleId ? await lockSale(tx, actor, saleId.data) : null;
    if (saleId && !before) return NOT_FOUND;
    if (before && before.status !== "DRAFT") return NOT_DRAFT;
    const savedItems = before
      ? await tx
          .select()
          .from(exampleSaleItems)
          .where(eq(exampleSaleItems.exampleSaleId, before.id))
          .orderBy(asc(exampleSaleItems.position))
      : [];

    // Barang wajib ada dan aktif. Yang sudah tersimpan di draf ini boleh tetap walau kini nonaktif.
    const goods = await tx
      .select({ id: examples.id, name: examples.name, isActive: examples.isActive })
      .from(examples)
      .where(
        and(
          inArray(examples.id, [...new Set(items.map((item) => item.exampleId))]),
          tenantScope(examples.tenantId, actor.tenantId), // [multi-tenant]
        ),
      );
    const savedIds = new Set(savedItems.map((item) => item.exampleId));
    const goodsById = new Map(
      goods.filter((item) => item.isActive || savedIds.has(item.id)).map((item) => [item.id, item]),
    );
    const lines = items.map((item, position) => ({
      ...item,
      position,
      itemName: goodsById.get(item.exampleId)?.name ?? "",
    }));
    if (lines.some((line) => !line.itemName)) {
      return fieldError("items", "Ada barang yang tidak ditemukan atau sudah nonaktif. Pilih barang lain.");
    }

    const total = saleTotal(lines);
    const number = finalize
      ? await nextDocumentNumber(tx, {
          prefix: "EXS",
          reset: "monthly",
          tenantId: actor.tenantId, // [multi-tenant]
          // Periode nomor mengikuti tanggal transaksi (tengah hari: aman dari geser zona waktu).
          date: new Date(`${header.saleDate}T05:00:00Z`),
        })
      : null;
    const values = {
      ...header,
      total,
      updatedBy: actor.id,
      ...(finalize ? { status: "FINAL", number, finalizedAt: new Date(), finalizedBy: actor.id } : {}),
    };

    let id: string;
    if (before) {
      id = before.id;
      await tx.update(exampleSales).set(values).where(eq(exampleSales.id, id));
      await tx.delete(exampleSaleItems).where(eq(exampleSaleItems.exampleSaleId, id));
    } else {
      const [created] = await tx
        .insert(exampleSales)
        .values({
          ...values,
          tenantId: actor.tenantId, // [multi-tenant]
          createdBy: actor.id,
        })
        .returning({ id: exampleSales.id });
      id = created.id;
    }
    await tx.insert(exampleSaleItems).values(
      lines.map((line) => ({
        ...line,
        tenantId: actor.tenantId, // [multi-tenant]
        exampleSaleId: id,
      })),
    );

    const entry = {
      userId: actor.id,
      tenantId: actor.tenantId, // [multi-tenant]
      entityName: "example_sales",
      entityId: id,
      ipAddress: ip,
    };
    const next = { ...header, items: describeItems(lines), total };
    if (before) {
      const changes = diffValues({ ...before, items: describeItems(savedItems) }, next);
      if (Object.keys(changes.newValues).length > 0) {
        await logAudit({ ...entry, action: "EXAMPLE_SALE_UPDATED", ...changes }, tx);
      }
    } else {
      await logAudit({ ...entry, action: "EXAMPLE_SALE_CREATED", newValues: next }, tx);
    }
    if (finalize) await logAudit({ ...entry, action: "EXAMPLE_SALE_FINALIZED", newValues: { number, total } }, tx);

    return { success: true, data: { id, number } };
  });

  if (result.success) revalidateExampleSales();
  return result;
}

// ---------------------------------------------------------------------------
// Batalkan (hanya FINAL) & hapus permanen (hanya DRAFT)
// ---------------------------------------------------------------------------

export async function cancelExampleSale(saleId: string, formData: FormData): Promise<ActionResult> {
  const id = exampleSaleIdSchema.safeParse(saleId);
  if (!id.success) return NOT_FOUND;
  const reason = cancelReasonSchema.safeParse(formData.get("reason") ?? "");
  if (!reason.success) return fieldError("reason", reason.error.issues[0].message);

  const actor = await getActor("example-sale:cancel");
  if (!actor) return FORBIDDEN;

  const ip = await getClientIp();
  const result = await db.transaction(async (tx): Promise<ActionResult> => {
    const sale = await lockSale(tx, actor, id.data);
    if (!sale) return NOT_FOUND;
    if (sale.status !== "FINAL") return { success: false, message: "Hanya penjualan final yang bisa dibatalkan." };

    await tx
      .update(exampleSales)
      .set({
        status: "CANCELLED",
        cancelReason: reason.data,
        cancelledAt: new Date(),
        cancelledBy: actor.id,
        updatedBy: actor.id,
      })
      .where(eq(exampleSales.id, sale.id));
    await logAudit(
      {
        userId: actor.id,
        action: "EXAMPLE_SALE_CANCELLED",
        tenantId: actor.tenantId, // [multi-tenant]
        entityName: "example_sales",
        entityId: sale.id,
        newValues: { number: sale.number, reason: reason.data },
        ipAddress: ip,
      },
      tx,
    );
    return { success: true, data: undefined };
  });

  if (result.success) revalidateExampleSales();
  return result;
}

export async function deleteExampleSale(saleId: string): Promise<ActionResult> {
  const id = exampleSaleIdSchema.safeParse(saleId);
  if (!id.success) return NOT_FOUND;

  const actor = await getActor("example-sale:manage");
  if (!actor) return FORBIDDEN;

  const ip = await getClientIp();
  const result = await db.transaction(async (tx): Promise<ActionResult> => {
    const sale = await lockSale(tx, actor, id.data);
    if (!sale) return NOT_FOUND;
    if (sale.status !== "DRAFT") {
      return { success: false, message: "Penjualan yang sudah final tidak bisa dihapus, hanya dibatalkan." };
    }
    const items = await tx
      .select()
      .from(exampleSaleItems)
      .where(eq(exampleSaleItems.exampleSaleId, sale.id))
      .orderBy(asc(exampleSaleItems.position));

    // Baris barang ikut terhapus (foreign key CASCADE).
    await tx.delete(exampleSales).where(eq(exampleSales.id, sale.id));
    await logAudit(
      {
        userId: actor.id,
        action: "EXAMPLE_SALE_DELETED",
        tenantId: actor.tenantId, // [multi-tenant]
        entityName: "example_sales",
        entityId: sale.id,
        oldValues: {
          saleDate: sale.saleDate,
          customerName: sale.customerName,
          notes: sale.notes,
          items: describeItems(items),
          total: sale.total,
        },
        ipAddress: ip,
      },
      tx,
    );
    return { success: true, data: undefined };
  });

  if (result.success) revalidateExampleSales();
  return result;
}

// ---------------------------------------------------------------------------
// Helper (tanpa export → bukan Server Action, tidak bisa dipanggil dari browser)
// ---------------------------------------------------------------------------

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Actor = NonNullable<Awaited<ReturnType<typeof getActor>>>;

// [multi-tenant:start]
// Pelaku yang punya izin ini beserta usaha yang sedang dibuka, atau null.
// [multi-tenant:end]
// [single-tenant] // Pelaku yang punya izin ini, atau null.
async function getActor(permission: Permission) {
  const user = await verifySession();
  if (!can(user, permission)) return null;
  // [multi-tenant:start]
  if (!user.activeTenant) return null;
  return { ...user, tenantId: user.activeTenant.id };
  // [multi-tenant:end]
  // [single-tenant] return user;
}

// Membaca sekaligus mengunci satu transaksi sampai transaksi database selesai.
async function lockSale(tx: Transaction, actor: Actor, id: string) {
  // [single-tenant] void actor;
  const [sale] = await tx
    .select()
    .from(exampleSales)
    .where(
      and(
        eq(exampleSales.id, id),
        tenantScope(exampleSales.tenantId, actor.tenantId), // [multi-tenant]
      ),
    )
    .for("update");
  return sale ?? null;
}

// Ringkasan baris barang untuk audit log: "Beras × 2 @ 15000; Gula × 1 @ 12000".
function describeItems(items: { itemName: string; quantity: number; unitPrice: number }[]) {
  return items.map((item) => `${item.itemName} × ${item.quantity} @ ${item.unitPrice}`).join("; ");
}

function parseJson(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

// "layout" mencakup /example-sales, /example-sales/new, dan /example-sales/[id].
function revalidateExampleSales() {
  revalidatePath("/example-sales", "layout");
}
