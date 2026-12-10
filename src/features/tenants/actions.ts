// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Server Action kelola usaha (tenant). Hanya akun platform (permission
// `tenant:manage`) yang boleh. Urutannya sama dengan features/users/actions.ts:
// validasi zod → otorisasi → cek data → simpan + audit dalam satu transaksi →
// revalidate → ActionResult.
//
// Masuk/keluar usaha (enterTenant/leaveTenant) dipanggil dari <form action>,
// jadi tidak mengembalikan ActionResult, melainkan redirect.
//
// Usaha tidak dihapus lewat aplikasi, hanya dinonaktifkan (penggunanya tidak bisa
// login, data tetap utuh). Bila benar-benar perlu dihapus, lakukan langsung di database.

"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { diffValues, FORBIDDEN, invalidInput } from "@/lib/action-helpers";
import { logAudit } from "@/lib/audit";
import { clearActiveTenantCookie, setActiveTenantCookie } from "@/lib/auth/active-tenant";
import { verifySession } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { db, isUniqueViolation } from "@/lib/db";
import { tenants } from "@/lib/db/schema";
import { getPlatformSettings } from "@/lib/platform-settings";
import { getClientIp } from "@/lib/request";
import { addDays } from "@/lib/subscription-access";
import type { ActionResult } from "@/types/action-result";
import { getTenantDetail } from "./queries";
import { tenantIdSchema, tenantSchema } from "./schemas";

const NOT_FOUND = { success: false, message: "Usaha tidak ditemukan." } as const;
const NAME_TAKEN = {
  success: false as const,
  message: "Periksa kembali isian Anda.",
  fieldErrors: { name: ["Nama sudah dipakai usaha lain"] },
};

function formValues(formData: FormData) {
  return {
    name: formData.get("name"),
    businessType: formData.get("businessType") ?? "",
    address: formData.get("address") ?? "",
    phoneNumber: formData.get("phoneNumber") ?? "",
  };
}

// ---------------------------------------------------------------------------
// Tambah & ubah
// ---------------------------------------------------------------------------

export async function createTenant(
  _prevState: ActionResult<{ id: string }> | undefined,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const parsed = tenantSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidInput(parsed.error);

  const actor = await getTenantManager();
  if (!actor) return FORBIDDEN;

  const data = parsed.data;
  const ip = await getClientIp();
  // Masa gratis usaha baru (Pengaturan platform), dihitung dari sekarang.
  const subscriptionUntil = addDays(new Date(), (await getPlatformSettings()).freeDays);
  try {
    const tenantId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(tenants)
        .values({ ...data, subscriptionUntil, createdBy: actor.id, updatedBy: actor.id })
        .returning({ id: tenants.id });
      await logAudit(
        {
          userId: actor.id,
          action: "TENANT_CREATED",
          tenantId: null, // aktivitas tingkat platform
          entityName: "tenants",
          entityId: created.id,
          newValues: data,
          ipAddress: ip,
        },
        tx,
      );
      return created.id;
    });
    revalidateTenants();
    return { success: true, data: { id: tenantId } };
  } catch (error) {
    // Nama ganda ditolak UNIQUE constraint database (aman walau dua orang submit bersamaan).
    if (isUniqueViolation(error)) return NAME_TAKEN;
    throw error;
  }
}

export async function updateTenant(_prevState: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const tenantId = tenantIdSchema.safeParse(formData.get("tenantId"));
  if (!tenantId.success) return NOT_FOUND;

  const parsed = tenantSchema.safeParse(formValues(formData));
  if (!parsed.success) return invalidInput(parsed.error);

  const actor = await getTenantManager();
  if (!actor) return FORBIDDEN;

  const before = await getTenantDetail(tenantId.data);
  if (!before) return NOT_FOUND;

  const data = parsed.data;
  const { oldValues, newValues } = diffValues(before, data);
  if (Object.keys(newValues).length === 0) return { success: true, data: undefined };

  const ip = await getClientIp();
  try {
    const found = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(tenants)
        .set({ ...data, updatedBy: actor.id })
        .where(eq(tenants.id, before.id))
        .returning({ id: tenants.id });
      if (!row) return false;
      await logAudit(
        {
          userId: actor.id,
          action: "TENANT_UPDATED",
          tenantId: null,
          entityName: "tenants",
          entityId: before.id,
          oldValues,
          newValues,
          ipAddress: ip,
        },
        tx,
      );
      return true;
    });
    if (!found) return NOT_FOUND;
  } catch (error) {
    if (isUniqueViolation(error)) return NAME_TAKEN;
    throw error;
  }

  // Nama usaha tampil di header & pita usaha aktif, jadi seluruh layout dimuat ulang.
  revalidateTenants();
  revalidatePath("/", "layout");
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Aktifkan / nonaktifkan
// ---------------------------------------------------------------------------

// Usaha nonaktif: semua penggunanya tidak bisa login (lib/auth/tenant-context.ts),
// tetapi data tetap utuh dan akun platform tetap bisa membukanya.
// Dipanggil dari event handler, jadi argumennya divalidasi ulang.
export async function setTenantActive(tenantId: string, active: boolean): Promise<ActionResult> {
  const input = z.object({ tenantId: tenantIdSchema, active: z.boolean() }).safeParse({ tenantId, active });
  if (!input.success) return NOT_FOUND;

  const actor = await getTenantManager();
  if (!actor) return FORBIDDEN;

  const ip = await getClientIp();
  const found = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(tenants)
      .set({ isActive: input.data.active, updatedBy: actor.id })
      .where(eq(tenants.id, input.data.tenantId))
      .returning({ id: tenants.id });
    if (!row) return false;
    await logAudit(
      {
        userId: actor.id,
        action: input.data.active ? "TENANT_ACTIVATED" : "TENANT_DEACTIVATED",
        tenantId: null,
        entityName: "tenants",
        entityId: row.id,
        ipAddress: ip,
      },
      tx,
    );
    return true;
  });
  if (!found) return NOT_FOUND;

  revalidateTenants();
  revalidatePath("/", "layout");
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Masuk / keluar usaha (lib/auth/active-tenant.ts)
// ---------------------------------------------------------------------------

// Dipanggil dari <form action={enterTenant}> (tombol Buka di kartu & detail):
// hidden input tenantId. Gagal validasi → kembali ke daftar usaha.
export async function enterTenant(formData: FormData) {
  const actor = await verifySession();
  if (!can(actor, "tenant:manage")) redirect("/");

  const tenantId = tenantIdSchema.safeParse(formData.get("tenantId"));
  if (!tenantId.success) redirect("/tenants");

  const tenant = await getTenantDetail(tenantId.data);
  if (!tenant) redirect("/tenants");

  await setActiveTenantCookie(tenant.id);
  // Data user (termasuk activeTenant) di-cache per sesi; buang agar menu &
  // halaman langsung memakai usaha yang baru dipilih.
  revalidatePath("/", "layout");
  redirect("/");
}

export async function leaveTenant() {
  const actor = await verifySession();
  if (can(actor, "tenant:manage")) await clearActiveTenantCookie();
  revalidatePath("/", "layout");
  // Kembali ke daftar usaha untuk memilih usaha lain.
  redirect("/tenants");
}

// ---------------------------------------------------------------------------
// Helper (tanpa export → bukan Server Action)
// ---------------------------------------------------------------------------

async function getTenantManager() {
  const user = await verifySession();
  return can(user, "tenant:manage") ? user : null;
}

// "layout" mencakup /tenants, /tenants/new, dan /tenants/[id].
function revalidateTenants() {
  revalidatePath("/tenants", "layout");
}
