// [multi-tenant] Seluruh folder features/settings khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Server Action Pengaturan platform (permission settings:manage, hanya admin
// platform): kontak admin, rekening pembayaran, masa gratis, gambar
// QRIS statis. Harga paket & harga khusus per usaha ada di
// features/subscriptions/actions.ts. Setiap perubahan dicatat di audit log
// (SETTINGS_UPDATED, tingkat platform).

"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logAudit } from "@/lib/audit";
import { verifySession } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { paymentBankAccounts, platformSettings } from "@/lib/db/schema";
import { getPlatformSettings, PLATFORM_SETTINGS_ID } from "@/lib/platform-settings";
import { getClientIp } from "@/lib/request";
import { deleteObject, putObject } from "@/lib/storage";
import type { ActionResult } from "@/types/action-result";
import {
  bankAccountIdSchema,
  bankAccountSchema,
  platformSettingsSchema,
  QRIS_IMAGE_TYPES,
  QRIS_MAX_BYTES,
} from "./schemas";

const FORBIDDEN = { success: false, message: "Anda tidak memiliki akses." } as const;

async function getSettingsManager() {
  const user = await verifySession();
  return can(user, "settings:manage") ? user : null;
}

// Mencatat perubahan pengaturan di audit log (tingkat platform, tanpa data rahasia).
async function auditSettings(actorId: string, newValues: Record<string, unknown>) {
  await logAudit({
    userId: actorId,
    action: "SETTINGS_UPDATED",
    tenantId: null,
    entityName: "platform_settings",
    entityId: PLATFORM_SETTINGS_ID,
    newValues,
    ipAddress: await getClientIp(),
  });
}

export async function updatePlatformSettings(
  _prevState: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await getSettingsManager();
  if (!actor) return FORBIDDEN;

  const parsed = platformSettingsSchema.safeParse({
    adminPhone: formData.get("adminPhone") ?? "",
    freeDays: formData.get("freeDays") ?? "",
  });
  if (!parsed.success) {
    return {
      success: false,
      message: "Periksa kembali isian Anda.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  await db
    .insert(platformSettings)
    .values({ id: PLATFORM_SETTINGS_ID, ...parsed.data })
    .onConflictDoUpdate({ target: platformSettings.id, set: parsed.data });
  await auditSettings(actor.id, parsed.data);

  revalidatePath("/", "layout");
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Rekening bank tujuan transfer (bisa lebih dari satu)
// ---------------------------------------------------------------------------

export async function addBankAccount(_prevState: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const actor = await getSettingsManager();
  if (!actor) return FORBIDDEN;

  const parsed = bankAccountSchema.safeParse({
    bankName: formData.get("bankName") ?? "",
    accountNumber: formData.get("accountNumber") ?? "",
    accountName: formData.get("accountName") ?? "",
  });
  if (!parsed.success) {
    return {
      success: false,
      message: "Periksa kembali isian Anda.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  await db.insert(paymentBankAccounts).values(parsed.data);
  await auditSettings(actor.id, { rekeningDitambah: `${parsed.data.bankName} a.n. ${parsed.data.accountName}` });

  revalidatePath("/", "layout");
  return { success: true, data: undefined };
}

export async function deleteBankAccount(id: string): Promise<ActionResult> {
  const actor = await getSettingsManager();
  if (!actor) return FORBIDDEN;

  const parsed = bankAccountIdSchema.safeParse(id);
  if (!parsed.success) return { success: false, message: "Rekening tidak ditemukan." };

  const [row] = await db
    .delete(paymentBankAccounts)
    .where(eq(paymentBankAccounts.id, parsed.data))
    .returning({ bankName: paymentBankAccounts.bankName, accountName: paymentBankAccounts.accountName });
  if (!row) return { success: false, message: "Rekening tidak ditemukan." };
  await auditSettings(actor.id, { rekeningDihapus: `${row.bankName} a.n. ${row.accountName}` });

  revalidatePath("/", "layout");
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Gambar QRIS statis
// ---------------------------------------------------------------------------

// Unggah/ganti gambar QRIS statis. File dari form (input type="file" name="qris").
export async function uploadQrisImage(_prevState: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const actor = await getSettingsManager();
  if (!actor) return FORBIDDEN;

  const file = formData.get("qris");
  if (!(file instanceof File) || file.size === 0) return { success: false, message: "Pilih file gambar QRIS." };
  if (!(QRIS_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return { success: false, message: "Format harus PNG, JPG, atau WebP." };
  }
  if (file.size > QRIS_MAX_BYTES) return { success: false, message: "Ukuran gambar maksimal 2 MB." };

  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const key = `platform/qris-${crypto.randomUUID()}.${extension}`;
  await putObject(key, new Uint8Array(await file.arrayBuffer()), file.type);

  const previous = (await getPlatformSettings()).qrisImageKey;
  await db
    .insert(platformSettings)
    .values({ id: PLATFORM_SETTINGS_ID, qrisImageKey: key })
    .onConflictDoUpdate({ target: platformSettings.id, set: { qrisImageKey: key } });
  if (previous) await deleteObject(previous).catch(() => undefined);
  await auditSettings(actor.id, { qris: "diganti" });

  revalidatePath("/", "layout");
  return { success: true, data: undefined };
}

export async function removeQrisImage(): Promise<ActionResult> {
  const actor = await getSettingsManager();
  if (!actor) return FORBIDDEN;

  const previous = (await getPlatformSettings()).qrisImageKey;
  await db.update(platformSettings).set({ qrisImageKey: null }).where(eq(platformSettings.id, PLATFORM_SETTINGS_ID));
  if (previous) await deleteObject(previous).catch(() => undefined);
  await auditSettings(actor.id, { qris: "dihapus" });

  revalidatePath("/", "layout");
  return { success: true, data: undefined };
}
