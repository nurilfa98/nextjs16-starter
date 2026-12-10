// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Server Action fitur langganan (docs/MULTI-TENANT.md bagian 7). Urutan tiap action
// sama dengan features/users/actions.ts: validasi zod → otorisasi → cek data →
// simpan + audit dalam satu transaksi → revalidate → ActionResult.
//
// - Admin usaha (subscription:view): memilih paket lalu "Saya sudah bayar" + bukti
//   → tagihan tercatat (CLAIMED) beserta pembayaran pertama; bila tagihan kurang
//   bayar, bukti berikutnya ditambahkan ke tagihan yang sama. Memilih paket saja
//   tidak menyimpan apa pun. Boleh dijalankan saat usaha terkunci, karena justru
//   dari sini admin usaha memperpanjang. Klaim bayar TIDAK mengubah akses; hanya
//   pembayaran yang diterima admin platform sampai lunas yang memperpanjang masa usaha.
// - Admin platform (subscription:manage): memeriksa tiap pembayaran → terima (isi
//   nominal masuk; lunas bila total ≥ harga, selain itu kurang bayar) atau tolak
//   (alasan wajib; bila belum ada yang diterima, tagihan ditolak final). Mencatat
//   pembayaran langsung. Harga paket & harga khusus diatur dengan settings:manage.
//   Tidak ada tombol batalkan: setiap baris tagihan adalah klaim dengan bukti.
//
// Perpanjangan dihitung di dalam transaksi dengan baris usaha dikunci
// (SELECT ... FOR UPDATE), supaya dua konfirmasi bersamaan tidak saling menimpa
// subscription_until. harga & periode SELALU dihitung di server, bukan dari browser.

"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { FORBIDDEN, invalidInput } from "@/lib/action-helpers";
import { logAudit } from "@/lib/audit";
import { verifySession } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { isSuperadmin } from "@/lib/auth/roles";
import { zonedYearMonth } from "@/lib/dates";
import { db } from "@/lib/db";
import {
  platformSettings,
  subscriptionPayments,
  subscriptionPlans,
  subscriptions,
  tenantPlanPrices,
  tenants,
} from "@/lib/db/schema";
import { formatRupiah } from "@/lib/format";
import { getPlatformSettings, PLATFORM_SETTINGS_ID } from "@/lib/platform-settings";
import { getClientIp } from "@/lib/request";
import { deleteObject, putObject } from "@/lib/storage";
import { nextPeriod } from "@/lib/subscription-access";
import { sendWhatsApp } from "@/lib/whatsapp";
import type { ActionResult } from "@/types/action-result";
import {
  OPEN_SUBSCRIPTION_STATUSES,
  PLAN_LABELS,
  PLAN_MONTHS,
  PROOF_MAX_BYTES,
  PROOF_TYPES,
  type PlanMonths,
} from "./constants";
import { notifyAdminsOfPaymentOutcome } from "./notifications";
import { planPrice } from "./pricing";
import { listPlans, listPlansForTenant } from "./queries";
import {
  acceptPaymentSchema,
  claimPaymentSchema,
  planPricingSchema,
  recordSubscriptionSchema,
  rejectPaymentSchema,
  tenantPlanPricesSchema,
} from "./schemas";

const NOT_FOUND = { success: false, message: "Tagihan tidak ditemukan." } as const;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ---------------------------------------------------------------------------
// Admin usaha: "Saya sudah bayar" (tagihan baru atau melengkapi kurang bayar)
// ---------------------------------------------------------------------------

export async function claimSubscriptionPaid(
  _prevState: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await verifySession();
  // Hanya pengguna yang terikat usaha (akun platform mencatat lewat recordSubscription).
  if (!can(actor, "subscription:view") || isSuperadmin(actor.role) || !actor.activeTenant) return FORBIDDEN;

  const parsed = claimPaymentSchema.safeParse({
    months: formData.get("months") ?? undefined,
    subscriptionId: formData.get("subscriptionId") ?? undefined,
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { success: false, message: "Pilih paket terlebih dahulu." };

  const file = formData.get("proof");
  if (!(file instanceof File) || file.size === 0) {
    return { success: false, message: "Unggah bukti transfer (foto/screenshot atau PDF)." };
  }
  if (!(PROOF_TYPES as readonly string[]).includes(file.type)) {
    return { success: false, message: "Format bukti harus PNG, JPG, WebP, atau PDF." };
  }
  if (file.size > PROOF_MAX_BYTES) return { success: false, message: "Ukuran bukti maksimal 3 MB." };

  const tenantId = actor.activeTenant.id;
  const { note } = parsed.data;

  // Mode 1: melengkapi tagihan kurang bayar milik usaha ini.
  // Mode 2: tagihan baru dari paket yang dipilih (harga dihitung di server).
  let subscriptionId: string;
  let months: PlanMonths;
  let price: number;
  let isNew = false;
  if (parsed.data.subscriptionId) {
    const [open] = await db
      .select({ id: subscriptions.id, months: subscriptions.months, price: subscriptions.price })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.id, parsed.data.subscriptionId),
          eq(subscriptions.tenantId, tenantId),
          eq(subscriptions.status, "UNDERPAID"),
        ),
      )
      .limit(1);
    if (!open) return { success: false, message: "Tagihan kurang bayar tidak ditemukan." };
    subscriptionId = open.id;
    months = open.months as PlanMonths;
    price = open.price;
  } else {
    if (parsed.data.months == null) return { success: false, message: "Pilih paket terlebih dahulu." };
    // Satu tagihan terbuka per usaha.
    if (await hasOpenSubscription(tenantId)) {
      return { success: false, message: "Masih ada tagihan yang belum selesai (menunggu konfirmasi / kurang bayar)." };
    }
    const quote = await quoteInvoice(tenantId, parsed.data.months);
    if (!quote.ok) return { success: false, message: quote.message };
    subscriptionId = crypto.randomUUID();
    ({ months, price } = quote);
    isNew = true;
  }

  const settings = await getPlatformSettings();
  const paymentId = crypto.randomUUID();
  const key = proofKey(tenantId, paymentId, file.type);
  await putObject(key, new Uint8Array(await file.arrayBuffer()), file.type);

  const ip = await getClientIp();
  try {
    await db.transaction(async (tx) => {
      if (isNew) {
        await tx.insert(subscriptions).values({
          id: subscriptionId,
          tenantId,
          months,
          price, // snapshot
          status: "CLAIMED",
          createdBy: actor.id,
        });
      } else {
        // Kurang bayar → ada pembayaran baru yang menunggu konfirmasi.
        await tx.update(subscriptions).set({ status: "CLAIMED" }).where(eq(subscriptions.id, subscriptionId));
      }
      await tx.insert(subscriptionPayments).values({
        id: paymentId,
        subscriptionId,
        tenantId,
        status: "PENDING",
        proofKey: key,
        note,
        createdBy: actor.id,
      });
      await logAudit(
        {
          userId: actor.id,
          action: "SUBSCRIPTION_CLAIMED",
          entityName: "subscriptions",
          entityId: subscriptionId,
          newValues: { paket: PLAN_LABELS[months], harga: price, baru: isNew },
          ipAddress: ip,
        },
        tx,
      );
    });
  } catch (error) {
    await deleteObject(key).catch(() => undefined);
    throw error;
  }

  // Beri tahu admin platform; gagal kirim tidak membatalkan klaim.
  if (settings.adminPhone) {
    await sendWhatsApp({
      to: settings.adminPhone,
      text: [
        `${isNew ? "Klaim pembayaran langganan" : "Bukti pelunasan kurang bayar"} dari ${actor.activeTenant.name} (${actor.fullName}).`,
        `Paket ${PLAN_LABELS[months]}, tagihan ${formatRupiah(price)}.`,
        note ? `Catatan: ${note}` : null,
        "Cek mutasi rekening lalu terima/tolak di menu Tagihan.",
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }

  revalidateSubscriptionPages();
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Admin platform: memeriksa pembayaran
// ---------------------------------------------------------------------------

// Terima pembayaran dengan nominal yang benar-benar masuk. Total diterima
// ≥ harga → tagihan lunas, masa usaha diperpanjang; kurang → UNDERPAID
// (admin usaha melengkapi pada tagihan yang sama).
export async function acceptPayment(
  paymentId: string,
  amountReceived: string,
  note?: string,
): Promise<ActionResult<{ remaining: number }>> {
  const actor = await verifySession();
  if (!can(actor, "subscription:manage")) return FORBIDDEN;

  const parsed = acceptPaymentSchema.safeParse({ paymentId, amountReceived, note: note ?? "" });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Periksa kembali isian Anda." };
  }

  const ip = await getClientIp();
  const result = await db.transaction(async (tx) => {
    const [payment] = await tx
      .select({ id: subscriptionPayments.id, subscriptionId: subscriptionPayments.subscriptionId })
      .from(subscriptionPayments)
      .where(and(eq(subscriptionPayments.id, parsed.data.paymentId), eq(subscriptionPayments.status, "PENDING")))
      .for("update");
    if (!payment) return null;

    const [invoice] = await tx
      .select({
        id: subscriptions.id,
        tenantId: subscriptions.tenantId,
        months: subscriptions.months,
        price: subscriptions.price,
        amountPaid: subscriptions.amountPaid,
      })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.id, payment.subscriptionId),
          inArray(subscriptions.status, [...OPEN_SUBSCRIPTION_STATUSES]),
        ),
      )
      .for("update");
    if (!invoice) return null;

    const now = new Date();
    await tx
      .update(subscriptionPayments)
      .set({
        status: "ACCEPTED",
        amountReceived: parsed.data.amountReceived,
        reviewNote: parsed.data.note,
        reviewedAt: now,
        reviewedBy: actor.id,
      })
      .where(eq(subscriptionPayments.id, payment.id));

    const amountPaid = invoice.amountPaid + parsed.data.amountReceived;
    const paidOff = amountPaid >= invoice.price;
    let until: Date | null = null;
    if (paidOff) {
      const period = await extendTenant(tx, invoice.tenantId, invoice.months);
      if (!period) return null;
      until = period.endsAt;
      await tx
        .update(subscriptions)
        .set({
          status: "ACTIVE",
          amountPaid,
          startsAt: period.startsAt,
          endsAt: period.endsAt,
          paidAt: now,
          confirmedBy: actor.id,
        })
        .where(eq(subscriptions.id, invoice.id));
    } else {
      await tx.update(subscriptions).set({ status: "UNDERPAID", amountPaid }).where(eq(subscriptions.id, invoice.id));
    }
    await logAudit(
      {
        userId: actor.id,
        action: "SUBSCRIPTION_PAYMENT_ACCEPTED",
        tenantId: null, // aktivitas tingkat platform
        entityName: "subscriptions",
        entityId: invoice.id,
        newValues: { diterima: parsed.data.amountReceived, harga: invoice.price, lunas: paidOff },
        ipAddress: ip,
      },
      tx,
    );
    return {
      tenantId: invoice.tenantId,
      remaining: paidOff ? 0 : invoice.price - amountPaid,
      until,
      price: invoice.price,
    };
  });
  if (!result) return NOT_FOUND;

  // Kabari admin usaha (lunas / kurang bayar); gagal kirim tidak membatalkan keputusan.
  await notifyAdminsOfPaymentOutcome(
    result.tenantId,
    result.until
      ? { kind: "paid", until: result.until }
      : { kind: "underpaid", received: parsed.data.amountReceived, remaining: result.remaining, price: result.price },
  );

  revalidateSubscriptionPages();
  return { success: true, data: { remaining: result.remaining } };
}

// Tolak satu pembayaran (dana tidak masuk / bukti palsu). Bila tagihan belum
// pernah menerima pembayaran → tagihan ditolak final (REJECTED, mulai lagi dari
// pilihan paket); bila sudah ada yang diterima → kembali UNDERPAID.
export async function rejectPayment(paymentId: string, reason: string): Promise<ActionResult> {
  const actor = await verifySession();
  if (!can(actor, "subscription:manage")) return FORBIDDEN;

  const parsed = rejectPaymentSchema.safeParse({ paymentId, reason });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Periksa kembali isian Anda." };
  }

  const ip = await getClientIp();
  const tenantId = await db.transaction(async (tx) => {
    const [payment] = await tx
      .select({ id: subscriptionPayments.id, subscriptionId: subscriptionPayments.subscriptionId })
      .from(subscriptionPayments)
      .where(and(eq(subscriptionPayments.id, parsed.data.paymentId), eq(subscriptionPayments.status, "PENDING")))
      .for("update");
    if (!payment) return null;

    const [invoice] = await tx
      .select({ id: subscriptions.id, tenantId: subscriptions.tenantId, amountPaid: subscriptions.amountPaid })
      .from(subscriptions)
      .where(eq(subscriptions.id, payment.subscriptionId))
      .for("update");
    if (!invoice) return null;

    const now = new Date();
    await tx
      .update(subscriptionPayments)
      .set({ status: "REJECTED", reviewNote: parsed.data.reason, reviewedAt: now, reviewedBy: actor.id })
      .where(eq(subscriptionPayments.id, payment.id));

    if (invoice.amountPaid > 0) {
      await tx.update(subscriptions).set({ status: "UNDERPAID" }).where(eq(subscriptions.id, invoice.id));
    } else {
      await tx
        .update(subscriptions)
        .set({ status: "REJECTED", rejectedAt: now, rejectionNote: parsed.data.reason })
        .where(eq(subscriptions.id, invoice.id));
    }
    await logAudit(
      {
        userId: actor.id,
        action: "SUBSCRIPTION_PAYMENT_REJECTED",
        tenantId: null,
        entityName: "subscriptions",
        entityId: invoice.id,
        newValues: { alasan: parsed.data.reason },
        ipAddress: ip,
      },
      tx,
    );
    return invoice.tenantId;
  });
  if (!tenantId) return NOT_FOUND;

  // Kabari admin usaha beserta alasannya; gagal kirim tidak membatalkan keputusan.
  await notifyAdminsOfPaymentOutcome(tenantId, { kind: "rejected", reason: parsed.data.reason });

  revalidateSubscriptionPages();
  return { success: true, data: undefined };
}

// Admin platform mencatat pembayaran langsung untuk sebuah usaha (tunai/transfer
// saat kunjungan). Harga = harga yang berlaku untuk usaha itu; langsung lunas
// (tagihan + satu pembayaran diterima) dan masa aktif diperpanjang.
export async function recordSubscriptionForTenant(
  _prevState: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await verifySession();
  if (!can(actor, "subscription:manage")) return FORBIDDEN;

  const parsed = recordSubscriptionSchema.safeParse({
    tenantId: formData.get("tenantId"),
    months: formData.get("months"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return invalidInput(parsed.error);
  const { tenantId, note } = parsed.data;

  if (await hasOpenSubscription(tenantId)) {
    return {
      success: false,
      message: "Masih ada tagihan usaha ini yang belum selesai (menunggu konfirmasi / kurang bayar).",
    };
  }
  const quote = await quoteInvoice(tenantId, parsed.data.months);
  if (!quote.ok) return { success: false, message: quote.message };
  const { months, price } = quote;

  const ip = await getClientIp();
  const created = await db.transaction(async (tx) => {
    const period = await extendTenant(tx, tenantId, months);
    if (!period) return false;
    const now = new Date();
    const subscriptionId = crypto.randomUUID();
    await tx.insert(subscriptions).values({
      id: subscriptionId,
      tenantId,
      months,
      price,
      amountPaid: price,
      status: "ACTIVE",
      startsAt: period.startsAt,
      endsAt: period.endsAt,
      paidAt: now,
      note,
      createdBy: actor.id,
      confirmedBy: actor.id,
    });
    await tx.insert(subscriptionPayments).values({
      subscriptionId,
      tenantId,
      status: "ACCEPTED",
      amountReceived: price,
      reviewNote: note,
      reviewedAt: now,
      reviewedBy: actor.id,
      createdBy: actor.id,
    });
    await logAudit(
      {
        userId: actor.id,
        action: "SUBSCRIPTION_RECORDED",
        tenantId: null,
        entityName: "subscriptions",
        entityId: subscriptionId,
        newValues: { paket: PLAN_LABELS[months], harga: price, catatan: note },
        ipAddress: ip,
      },
      tx,
    );
    return true;
  });
  if (!created) return { success: false, message: "Usaha tidak ditemukan." };

  revalidateSubscriptionPages();
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Pembantu
// ---------------------------------------------------------------------------

async function hasOpenSubscription(tenantId: string) {
  const [open] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(and(eq(subscriptions.tenantId, tenantId), inArray(subscriptions.status, [...OPEN_SUBSCRIPTION_STATUSES])))
    .limit(1);
  return open != null;
}

// Nama berkas bukti: awalan "YYYY-MM/" = folder per bulan di bucket (R2 membuat
// "folder" dari awalan nama file), agar bukti transaksi lama mudah dibersihkan
// manual per bulan dari dashboard Cloudflare.
function proofKey(tenantId: string, paymentId: string, mimeType: string) {
  const extension =
    mimeType === "application/pdf"
      ? "pdf"
      : mimeType === "image/png"
        ? "png"
        : mimeType === "image/webp"
          ? "webp"
          : "jpg";
  const { year, month } = zonedYearMonth(new Date());
  const folder = `${year}-${String(month).padStart(2, "0")}`;
  return `${folder}/bukti-transfer/${tenantId}/${paymentId}.${extension}`;
}

// Kunci baris usaha, hitung periode baru dari subscription_until yang sedang
// berjalan, lalu simpan. Mengembalikan periode, atau null bila usaha tidak ada.
async function extendTenant(tx: Transaction, tenantId: string, months: number) {
  const [tenant] = await tx
    .select({ subscriptionUntil: tenants.subscriptionUntil })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .for("update");
  if (!tenant) return null;

  const period = nextPeriod(tenant.subscriptionUntil, months);
  await tx.update(tenants).set({ subscriptionUntil: period.endsAt }).where(eq(tenants.id, tenantId));
  return period;
}

// Harga tagihan baru untuk periode yang dipilih, dihitung di server dari harga
// yang berlaku untuk usaha ini (harga khusus bila ada).
async function quoteInvoice(
  tenantId: string,
  months: PlanMonths,
): Promise<{ ok: true; months: PlanMonths; price: number } | { ok: false; message: string }> {
  const plan = (await listPlansForTenant(tenantId)).find((p) => p.months === months);
  if (!plan || plan.price <= 0) {
    return { ok: false, message: "Harga paket ini belum diatur. Hubungi admin platform." };
  }
  return { ok: true, months, price: plan.price };
}

// ---------------------------------------------------------------------------
// Pengaturan harga (settings:manage)
// ---------------------------------------------------------------------------

export async function updatePlanPrices(
  _prevState: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await verifySession();
  if (!can(actor, "settings:manage")) return FORBIDDEN;

  const parsed = planPricingSchema.safeParse({
    monthlyPrice: formData.get("monthlyPrice") ?? "",
    discount6: formData.get("discount6") ?? "",
    discount12: formData.get("discount12") ?? "",
  });
  if (!parsed.success) return invalidInput(parsed.error);

  // Harga 6 bulan & 1 tahun dihitung di server dari harga per bulan + diskon
  // (pricing.ts), lalu disimpan per periode agar tagihan, kartu paket, dan harga
  // khusus usaha tetap membaca subscription_plans.
  const { discount6, discount12 } = parsed.data;
  const ip = await getClientIp();
  await db.transaction(async (tx) => {
    for (const months of PLAN_MONTHS) {
      const price = planPrice(parsed.data, months);
      await tx
        .insert(subscriptionPlans)
        .values({ months, price })
        .onConflictDoUpdate({ target: subscriptionPlans.months, set: { price } });
    }
    await tx
      .insert(platformSettings)
      .values({ id: PLATFORM_SETTINGS_ID, discount6, discount12 })
      .onConflictDoUpdate({ target: platformSettings.id, set: { discount6, discount12 } });
    await logAudit(
      {
        userId: actor.id,
        action: "PLAN_PRICES_UPDATED",
        tenantId: null,
        entityName: "subscription_plans",
        entityId: PLATFORM_SETTINGS_ID,
        newValues: { hargaPerBulan: parsed.data.monthlyPrice, diskon6: discount6, diskon12: discount12 },
        ipAddress: ip,
      },
      tx,
    );
  });

  revalidateSubscriptionPages();
  return { success: true, data: undefined };
}

// Harga khusus satu usaha: harga per bulan + diskon 6 bulan & 1 tahun, harga tiap
// periode dihitung di server (pricing.ts) seperti harga paket standar. Periode
// yang hasilnya SAMA dengan harga standar tidak disimpan sebagai harga khusus
// (barisnya dihapus), sehingga tetap mengikuti harga standar bila nanti diubah.
export async function saveTenantPlanPrices(
  _prevState: ActionResult | undefined,
  formData: FormData,
): Promise<ActionResult> {
  const actor = await verifySession();
  if (!can(actor, "settings:manage")) return FORBIDDEN;

  const parsed = tenantPlanPricesSchema.safeParse({
    tenantId: formData.get("tenantId"),
    monthlyPrice: formData.get("monthlyPrice") ?? "",
    discount6: formData.get("discount6") ?? "",
    discount12: formData.get("discount12") ?? "",
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return invalidInput(parsed.error);

  const { tenantId, note } = parsed.data;
  const standard = await listPlans();
  const ip = await getClientIp();

  await db.transaction(async (tx) => {
    for (const months of PLAN_MONTHS) {
      const price = planPrice(parsed.data, months);
      const standardPrice = standard.find((plan) => plan.months === months)?.price ?? 0;
      if (price === standardPrice) {
        await tx
          .delete(tenantPlanPrices)
          .where(and(eq(tenantPlanPrices.tenantId, tenantId), eq(tenantPlanPrices.months, months)));
      } else {
        await tx
          .insert(tenantPlanPrices)
          .values({ tenantId, months, price, note })
          .onConflictDoUpdate({ target: [tenantPlanPrices.tenantId, tenantPlanPrices.months], set: { price, note } });
      }
    }
    await logAudit(
      {
        userId: actor.id,
        action: "TENANT_PRICES_UPDATED",
        tenantId: null,
        entityName: "tenants",
        entityId: tenantId,
        newValues: {
          hargaPerBulan: parsed.data.monthlyPrice,
          diskon6: parsed.data.discount6,
          diskon12: parsed.data.discount12,
        },
        ipAddress: ip,
      },
      tx,
    );
  });

  revalidateSubscriptionPages();
  return { success: true, data: undefined };
}

// Halaman yang menampilkan status/tagihan: Langganan (usaha), Tagihan & Pengaturan
// (platform), daftar & detail usaha (kartu status), dan layout (spanduk pengingat
// + data user yang di-cache).
function revalidateSubscriptionPages() {
  revalidatePath("/", "layout");
}
