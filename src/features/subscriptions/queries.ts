// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Query database fitur langganan. Pemanggil WAJIB sudah mengecek hak akses:
// admin usaha hanya boleh memanggil dengan tenantId usahanya sendiri (dari
// requireTenant), admin platform boleh untuk usaha mana pun. Penjelasan
// `await io()` ada di features/users/queries.ts.
//
// Tanggal diformat di server (lib/dates.ts khusus server) dan dikirim sebagai
// teks + angka (untuk mengurutkan) ke komponen.

import "server-only";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { io } from "next/cache";
import { formatDateTime, formatShortDate } from "@/lib/dates";
import { tenantHasPaid } from "@/lib/auth/tenant-context";
import { db } from "@/lib/db";
import { subscriptionPayments, subscriptionPlans, subscriptions, tenantPlanPrices, tenants } from "@/lib/db/schema";
import { getTenantAccess, type TenantAccess } from "@/lib/subscription-access";
import {
  OPEN_SUBSCRIPTION_STATUSES,
  PLAN_MONTHS,
  type PaymentStatus,
  type PlanMonths,
  type SubscriptionStatus,
} from "./constants";
import type { SubscriptionFilters } from "./schemas";

// Batas baris per query; pencarian & halaman berjalan di browser (ARCHITECTURE.md bagian 3).
const LIST_LIMIT = 500;

export type PlanPrice = {
  months: PlanMonths;
  price: number; // harga total periode; 0 = belum diatur
  standardPrice: number; // harga standar (untuk menampilkan "harga khusus")
  custom: boolean; // true bila memakai harga khusus usaha
  note: string | null; // catatan harga khusus
};

// Satu pembayaran (bukti transfer) di bawah sebuah tagihan.
export type PaymentItem = {
  id: string;
  status: PaymentStatus;
  proofType: "image" | "pdf" | null; // bukti di /api/payments/[id]/proof
  note: string | null; // catatan pengirim
  amountReceived: number | null; // diisi admin platform saat diterima
  reviewNote: string | null; // keterangan admin / alasan tolak
  createdAtLabel: string;
  reviewedAtLabel: string | null;
};

export type SubscriptionItem = {
  id: string;
  tenantId: string;
  tenantName: string;
  months: PlanMonths;
  price: number;
  amountPaid: number; // Σ pembayaran diterima
  status: SubscriptionStatus;
  note: string | null;
  createdAtLabel: string;
  createdAtTime: number;
  periodLabel: string | null; // "1 Nov 2026 - 1 Des 2026" bila sudah lunas
  paidAtLabel: string | null;
  rejectedAtLabel: string | null;
  rejectionNote: string | null;
  // Pembayaran yang sedang menunggu konfirmasi (bila status CLAIMED).
  pendingPayment: PaymentItem | null;
};

export type TenantSubscriptionState = {
  access: TenantAccess;
  // Tagihan terbuka (menunggu konfirmasi / kurang bayar); maksimal satu per usaha.
  open: SubscriptionItem | null;
  // Penolakan terakhir, bila itu kejadian paling baru (belum ada klaim/lunas
  // sesudahnya): ditampilkan sebagai pemberitahuan di halaman Langganan.
  lastRejected: SubscriptionItem | null;
};

// Harga standar, urut 1/6/12 bulan.
export async function listPlans(): Promise<{ months: PlanMonths; price: number }[]> {
  await io();
  const rows = await db
    .select({ months: subscriptionPlans.months, price: subscriptionPlans.price })
    .from(subscriptionPlans);
  return PLAN_MONTHS.map((months) => ({ months, price: rows.find((row) => row.months === months)?.price ?? 0 }));
}

// Harga yang berlaku untuk satu usaha: harga khusus bila ada, selain itu standar.
export async function listPlansForTenant(tenantId: string): Promise<PlanPrice[]> {
  const [plans, custom] = await Promise.all([listPlans(), getTenantPlanPrices(tenantId)]);
  return plans.map((plan) => {
    const override = custom.find((row) => row.months === plan.months);
    return {
      months: plan.months,
      price: override?.price ?? plan.price,
      standardPrice: plan.price,
      custom: override != null,
      note: override?.note ?? null,
    };
  });
}

export async function getTenantPlanPrices(tenantId: string) {
  await io();
  const rows = await db
    .select({ months: tenantPlanPrices.months, price: tenantPlanPrices.price, note: tenantPlanPrices.note })
    .from(tenantPlanPrices)
    .where(eq(tenantPlanPrices.tenantId, tenantId));
  return rows.flatMap((row) =>
    (PLAN_MONTHS as readonly number[]).includes(row.months) ? [{ ...row, months: row.months as PlanMonths }] : [],
  );
}

// Status akses + tagihan terbuka satu usaha (halaman Langganan, detail usaha).
export async function getTenantSubscriptionState(tenantId: string): Promise<TenantSubscriptionState | null> {
  await io();
  const [[tenant], openRows, [latest]] = await Promise.all([
    db
      .select({ subscriptionUntil: tenants.subscriptionUntil, hasPaid: tenantHasPaid })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1),
    listOpenSubscriptions(tenantId),
    listSubscriptions({ tenantId, limit: 1 }),
  ]);
  if (!tenant) return null;
  return {
    access: getTenantAccess({ subscriptionUntil: tenant.subscriptionUntil, hasPaid: tenant.hasPaid }),
    open: openRows[0] ?? null,
    lastRejected: latest?.status === "REJECTED" ? latest : null,
  };
}

// Tagihan terbuka satu usaha; seharusnya maksimal satu.
export async function listOpenSubscriptions(tenantId: string) {
  await io();
  const rows = await selectSubscriptions()
    .where(and(eq(subscriptions.tenantId, tenantId), inArray(subscriptions.status, [...OPEN_SUBSCRIPTION_STATUSES])))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);
  return attachPendingPayments(rows);
}

// Daftar tagihan: satu usaha (admin usaha) atau semua usaha (admin platform, tenantId kosong).
export async function listSubscriptions({
  tenantId,
  status,
  limit = LIST_LIMIT,
}: SubscriptionFilters & { limit?: number }): Promise<SubscriptionItem[]> {
  await io();
  const rows = await selectSubscriptions()
    .where(
      and(
        tenantId ? eq(subscriptions.tenantId, tenantId) : undefined,
        status ? eq(subscriptions.status, status) : undefined,
      ),
    )
    // Yang perlu tindakan admin platform (menunggu konfirmasi) di atas, lalu
    // kurang bayar, lalu terbaru dulu.
    .orderBy(
      sql`CASE ${subscriptions.status} WHEN 'CLAIMED' THEN 0 WHEN 'UNDERPAID' THEN 1 ELSE 2 END`,
      desc(subscriptions.createdAt),
    )
    .limit(limit);
  return attachPendingPayments(rows);
}

function selectSubscriptions() {
  return db
    .select({
      id: subscriptions.id,
      tenantId: subscriptions.tenantId,
      tenantName: tenants.name,
      months: subscriptions.months,
      price: subscriptions.price,
      amountPaid: subscriptions.amountPaid,
      status: subscriptions.status,
      note: subscriptions.note,
      startsAt: subscriptions.startsAt,
      endsAt: subscriptions.endsAt,
      paidAt: subscriptions.paidAt,
      rejectedAt: subscriptions.rejectedAt,
      rejectionNote: subscriptions.rejectionNote,
      createdAt: subscriptions.createdAt,
    })
    .from(subscriptions)
    .innerJoin(tenants, eq(subscriptions.tenantId, tenants.id));
}

type SubscriptionRow = Awaited<ReturnType<ReturnType<typeof selectSubscriptions>["execute"]>>[number];

// Pembayaran yang menunggu konfirmasi ditempelkan ke tagihan terbuka
// (satu query untuk semua baris, menghindari N+1).
async function attachPendingPayments(rows: SubscriptionRow[]): Promise<SubscriptionItem[]> {
  const openIds = rows
    .filter((row) => (OPEN_SUBSCRIPTION_STATUSES as readonly string[]).includes(row.status))
    .map((row) => row.id);
  const pending = new Map<string, PaymentItem>();
  if (openIds.length > 0) {
    const payments = await db
      .select(paymentColumns)
      .from(subscriptionPayments)
      .where(and(inArray(subscriptionPayments.subscriptionId, openIds), eq(subscriptionPayments.status, "PENDING")))
      .orderBy(desc(subscriptionPayments.createdAt));
    for (const payment of payments) {
      if (!pending.has(payment.subscriptionId)) pending.set(payment.subscriptionId, toPaymentItem(payment));
    }
  }

  return rows.map(({ startsAt, endsAt, paidAt, rejectedAt, createdAt, ...row }) => ({
    ...row,
    months: row.months as PlanMonths,
    status: row.status as SubscriptionStatus,
    createdAtLabel: formatDateTime(createdAt),
    createdAtTime: createdAt.getTime(),
    // Format singkat tanpa nama hari: "12 Nov 2026 - 12 Des 2026".
    periodLabel: startsAt && endsAt ? `${formatShortDate(startsAt)} - ${formatShortDate(endsAt)}` : null,
    paidAtLabel: paidAt ? formatDateTime(paidAt) : null,
    rejectedAtLabel: rejectedAt ? formatDateTime(rejectedAt) : null,
    pendingPayment: pending.get(row.id) ?? null,
  }));
}

const paymentColumns = {
  id: subscriptionPayments.id,
  subscriptionId: subscriptionPayments.subscriptionId,
  status: subscriptionPayments.status,
  proofKey: subscriptionPayments.proofKey,
  note: subscriptionPayments.note,
  amountReceived: subscriptionPayments.amountReceived,
  reviewNote: subscriptionPayments.reviewNote,
  reviewedAt: subscriptionPayments.reviewedAt,
  createdAt: subscriptionPayments.createdAt,
};

type PaymentRow = {
  id: string;
  status: string;
  proofKey: string | null;
  note: string | null;
  amountReceived: number | null;
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
};

function toPaymentItem(row: PaymentRow): PaymentItem {
  return {
    id: row.id,
    status: row.status as PaymentStatus,
    proofType: row.proofKey == null ? null : row.proofKey.endsWith(".pdf") ? "pdf" : "image",
    note: row.note,
    amountReceived: row.amountReceived,
    reviewNote: row.reviewNote,
    createdAtLabel: formatDateTime(row.createdAt),
    reviewedAtLabel: row.reviewedAt ? formatDateTime(row.reviewedAt) : null,
  };
}

// Semua pembayaran satu tagihan, urut lama → baru (riwayat cicilan). Pemanggil
// wajib memastikan tagihan itu milik usaha yang berhak melihatnya.
export async function listPayments(subscriptionId: string): Promise<PaymentItem[]> {
  await io();
  const rows = await db
    .select(paymentColumns)
    .from(subscriptionPayments)
    .where(eq(subscriptionPayments.subscriptionId, subscriptionId))
    .orderBy(asc(subscriptionPayments.createdAt));
  return rows.map(toPaymentItem);
}

// Jumlah tagihan yang menunggu konfirmasi admin platform (lencana di tab Tagihan).
export async function countPendingSubscriptions() {
  await io();
  const [row] = await db.select({ total: count() }).from(subscriptions).where(eq(subscriptions.status, "CLAIMED"));
  return row?.total ?? 0;
}

// Key bukti transfer + usaha pemiliknya, untuk route /api/payments/[id]/proof.
export async function getPaymentProof(id: string) {
  const [row] = await db
    .select({ tenantId: subscriptionPayments.tenantId, proofKey: subscriptionPayments.proofKey })
    .from(subscriptionPayments)
    .where(eq(subscriptionPayments.id, id))
    .limit(1);
  return row ?? null;
}
