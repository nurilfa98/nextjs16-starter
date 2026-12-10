// Server Action modul Example. Urutan setiap action (docs/ARCHITECTURE.md bagian 3):
//
//   1. validasi input (zod)       → pesan per isian
// [multi-tenant:start]
//   2. izin                       → verifySession() + can(user, "example:manage") + usaha yang dibuka
//   3. cek data target & rujukan  → ada, milik usaha yang sama
// [multi-tenant:end]
// [single-tenant] //   2. izin                       → verifySession() + can(user, "example:manage")
// [single-tenant] //   3. cek data target & rujukan  → ada
//   4. simpan + audit             → satu transaksi
//   5. revalidatePath → ActionResult
//
// Hapus = hapus permanen (isi data disalin ke audit log). Data yang masih dipakai tabel
// lain ditolak database (foreign key RESTRICT) → inUseResult(). Data yang sudah dipakai
// [multi-tenant:start]
// dinonaktifkan (setActive), bukan dihapus. createdBy/updatedBy dan tenantId diisi dari
// [multi-tenant:end]
// [single-tenant] // dinonaktifkan (setActive), bukan dihapus. createdBy/updatedBy diisi dari
// sesi, tidak pernah dari input browser.
//
// Aturan bisnis khusus modul ini (mis. "harga tidak boleh di bawah modal") ditulis di
// fungsi checkBusinessRules() di bawah, atau service.ts bila berupa hitungan murni.

"use server";

import { and, eq } from "drizzle-orm"; // [multi-tenant]
// [single-tenant] import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { diffValues, FORBIDDEN, inUseResult, invalidInput } from "@/lib/action-helpers";
import { logAudit } from "@/lib/audit";
import { verifySession } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { tenantScope } from "@/lib/auth/tenant-scope"; // [multi-tenant]
import { db, referencingTable } from "@/lib/db";
import { examples } from "@/lib/db/schema";
import { nextDocumentNumber } from "@/lib/document-number";
import { getClientIp } from "@/lib/request";
import type { ActionResult } from "@/types/action-result";
import { getExample } from "./queries";
import { exampleIdSchema, exampleSchema, type ExampleInput } from "./schemas";

const NOT_FOUND = { success: false, message: "Example tidak ditemukan." } as const;

export type SaveExampleResult = { id: string };

// ---------------------------------------------------------------------------
// Tambah & ubah
// ---------------------------------------------------------------------------

export async function createExample(
  _prevState: ActionResult<SaveExampleResult> | undefined,
  formData: FormData,
): Promise<ActionResult<SaveExampleResult>> {
  const parsed = exampleSchema.safeParse(readForm(formData));
  if (!parsed.success) return invalidInput(parsed.error);

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const data = parsed.data;
  const ruleError = await checkBusinessRules(actor.tenantId, data); // [multi-tenant]
  // [single-tenant] const ruleError = await checkBusinessRules(data);
  if (ruleError) return ruleError;

  const ip = await getClientIp();
  const id = await db.transaction(async (tx) => {
    // Nomor diambil di transaksi yang sama: batal simpan = nomor ikut batal (tanpa lompatan).
    const number = await nextDocumentNumber(tx, { prefix: "EX", reset: "monthly", tenantId: actor.tenantId }); // [multi-tenant]
    // [single-tenant] const number = await nextDocumentNumber(tx, { prefix: "EX", reset: "monthly" });
    const [created] = await tx
      .insert(examples)
      .values({ ...data, number, tenantId: actor.tenantId, createdBy: actor.id, updatedBy: actor.id }) // [multi-tenant]
      // [single-tenant] .values({ ...data, number, createdBy: actor.id, updatedBy: actor.id })
      .returning({ id: examples.id });
    await logAudit(
      {
        userId: actor.id,
        action: "EXAMPLE_CREATED",
        tenantId: actor.tenantId, // [multi-tenant]
        entityName: "examples",
        entityId: created.id,
        newValues: { number, ...data },
        ipAddress: ip,
      },
      tx,
    );
    return created.id;
  });
  revalidateExamples();
  return { success: true, data: { id } };
}

export async function updateExample(
  _prevState: ActionResult<SaveExampleResult> | undefined,
  formData: FormData,
): Promise<ActionResult<SaveExampleResult>> {
  const id = exampleIdSchema.safeParse(formData.get("id"));
  if (!id.success) return NOT_FOUND;

  const parsed = exampleSchema.safeParse(readForm(formData));
  if (!parsed.success) return invalidInput(parsed.error);

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const before = await getExample(actor.tenantId, id.data); // [multi-tenant]
  // [single-tenant] const before = await getExample(id.data);
  if (!before) return NOT_FOUND;

  const data = parsed.data;
  const ruleError = await checkBusinessRules(actor.tenantId, data, before); // [multi-tenant]
  // [single-tenant] const ruleError = await checkBusinessRules(data, before);
  if (ruleError) return ruleError;

  const { oldValues, newValues } = diffValues(before, data);
  // Tidak ada yang berubah: tidak perlu menulis ke database maupun audit log.
  if (Object.keys(newValues).length === 0) return { success: true, data: { id: before.id } };

  const ip = await getClientIp();
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(examples)
      .set({ ...data, updatedBy: actor.id })
      .where(and(eq(examples.id, before.id), tenantScope(examples.tenantId, actor.tenantId))) // [multi-tenant]
      // [single-tenant] .where(eq(examples.id, before.id))
      .returning({ id: examples.id });
    if (!row) return false;
    await logAudit(
      {
        userId: actor.id,
        action: "EXAMPLE_UPDATED",
        tenantId: actor.tenantId, // [multi-tenant]
        entityName: "examples",
        entityId: before.id,
        oldValues,
        newValues,
        ipAddress: ip,
      },
      tx,
    );
    return true;
  });
  if (!updated) return NOT_FOUND;

  revalidateExamples();
  return { success: true, data: { id: before.id } };
}

// ---------------------------------------------------------------------------
// Aktifkan / nonaktifkan. Data nonaktif tidak muncul di pilihan modul lain, riwayat
// tetap utuh. Dipanggil dari event handler: argumen divalidasi ulang.
// ---------------------------------------------------------------------------

export async function setExampleActive(exampleId: string, active: boolean): Promise<ActionResult> {
  const input = z.object({ id: exampleIdSchema, active: z.boolean() }).safeParse({ id: exampleId, active });
  if (!input.success) return NOT_FOUND;

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const ip = await getClientIp();
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(examples)
      .set({ isActive: input.data.active, updatedBy: actor.id })
      .where(and(eq(examples.id, input.data.id), tenantScope(examples.tenantId, actor.tenantId))) // [multi-tenant]
      // [single-tenant] .where(eq(examples.id, input.data.id))
      .returning({ id: examples.id });
    if (!row) return false;
    await logAudit(
      {
        userId: actor.id,
        action: input.data.active ? "EXAMPLE_ACTIVATED" : "EXAMPLE_DEACTIVATED",
        tenantId: actor.tenantId, // [multi-tenant]
        entityName: "examples",
        entityId: row.id,
        ipAddress: ip,
      },
      tx,
    );
    return true;
  });
  if (!updated) return NOT_FOUND;

  revalidateExamples();
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Hapus permanen. Dipanggil dari event handler: argumen divalidasi ulang.
// ---------------------------------------------------------------------------

export async function deleteExample(exampleId: string): Promise<ActionResult> {
  const id = exampleIdSchema.safeParse(exampleId);
  if (!id.success) return NOT_FOUND;

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const target = await getExample(actor.tenantId, id.data); // [multi-tenant]
  // [single-tenant] const target = await getExample(id.data);
  if (!target) return NOT_FOUND;

  const ip = await getClientIp();
  try {
    const deleted = await db.transaction(async (tx) => {
      // [multi-tenant:start]
      const [row] = await tx
        .delete(examples)
        .where(and(eq(examples.id, target.id), tenantScope(examples.tenantId, actor.tenantId)))
        .returning({ id: examples.id });
      // [multi-tenant:end]
      // [single-tenant] const [row] = await tx.delete(examples).where(eq(examples.id, target.id)).returning({ id: examples.id });
      if (!row) return false;
      await logAudit(
        {
          userId: actor.id,
          action: "EXAMPLE_DELETED",
          tenantId: actor.tenantId, // [multi-tenant]
          entityName: "examples",
          entityId: target.id,
          oldValues: {
            number: target.number,
            name: target.name,
            category: target.category,
            status: target.status,
            amount: target.amount,
            quantity: target.quantity,
            dueDate: target.dueDate,
            contactPhone: target.contactPhone,
            isPriority: target.isPriority,
            notes: target.notes,
          },
          ipAddress: ip,
        },
        tx,
      );
      return true;
    });
    if (!deleted) return NOT_FOUND;
  } catch (error) {
    // Masih dirujuk tabel lain (foreign key RESTRICT).
    const table = referencingTable(error);
    if (table === null) throw error;
    return inUseResult("Example ini", table, true);
  }

  revalidateExamples();
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Helper (tanpa export → bukan Server Action, tidak bisa dipanggil dari browser)
// ---------------------------------------------------------------------------

// [multi-tenant:start]
// Pelaku yang boleh mengelola data ini beserta usaha yang sedang dibuka, atau null.
// [multi-tenant:end]
// [single-tenant] // Pelaku yang boleh mengelola data ini, atau null.
async function getManager() {
  const user = await verifySession();
  if (!can(user, "example:manage")) return null;
  // [multi-tenant:start]
  if (!user.activeTenant) return null;
  return { ...user, tenantId: user.activeTenant.id };
  // [multi-tenant:end]
  // [single-tenant] return user;
}

// Isian form → objek mentah untuk zod. Checkbox mengirim "on" bila dicentang.
function readForm(formData: FormData) {
  return {
    name: formData.get("name") ?? "",
    category: formData.get("category") ?? "",
    status: formData.get("status") ?? "",
    amount: formData.get("amount") ?? "",
    quantity: formData.get("quantity") ?? "",
    dueDate: formData.get("dueDate") ?? "",
    contactPhone: formData.get("contactPhone") ?? "",
    isPriority: formData.get("isPriority") === "on",
    notes: formData.get("notes") ?? "",
  };
}

// Aturan bisnis yang butuh database. `before` = data lama saat mengubah. Kembalikan
// fieldError(...) atau { success: false, message } untuk menolak; null = lolos.
// [multi-tenant:start]
async function checkBusinessRules(tenantId: string, data: ExampleInput, before?: ExampleInput) {
  // [multi-tenant:end]
  // [single-tenant] async function checkBusinessRules(data: ExampleInput, before?: ExampleInput) {
  void data;
  void before;
  void tenantId; // [multi-tenant]
  return null;
}

// "layout" mencakup /examples, /examples/new, dan /examples/[id].
function revalidateExamples() {
  revalidatePath("/examples", "layout");
}
