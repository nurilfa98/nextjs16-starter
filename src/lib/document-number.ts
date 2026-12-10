// Nomor dokumen otomatis dengan pemisah strip, per prefix (dan per usaha di mode multi tenant):
//
//   reset "monthly" → INV-2026-12-0001 (kembali ke 0001 setiap awal bulan)
//   reset "yearly"  → INV-2026-0001    (kembali ke 0001 setiap awal tahun)
//
// Periode mengikuti zona waktu perusahaan (APP_TIMEZONE). Lewat 9999 angkanya memanjang.
//
// Wajib dipanggil di DALAM transaksi yang sama dengan insert dokumennya. Satu perintah
// INSERT … ON CONFLICT DO UPDATE … RETURNING mengunci baris urutan sampai transaksi
// selesai: dua orang yang menyimpan bersamaan tidak mendapat nomor kembar, dan bila
// transaksi batal nomornya ikut batal (tidak ada nomor terlewat).
//
//   await db.transaction(async (tx) => {
//     const number = await nextDocumentNumber(tx, { prefix: "INV", reset: "monthly", tenantId });
//     await tx.insert(invoices).values({ ...data, number });
//   });
//
// Referensi: https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT

import "server-only";
import { sql } from "drizzle-orm";
import { zonedYearMonth } from "@/lib/dates";
import type { db } from "@/lib/db";
import { documentSequences } from "@/lib/db/schema";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type DocumentReset = "monthly" | "yearly";

export type DocumentNumberOptions = {
  // Huruf kapital tanpa strip, mis. "INV", "PO", "SJ".
  prefix: string;
  reset: DocumentReset;
  tenantId: string; // [multi-tenant]
  // Tanggal dokumen (bawaan: sekarang), menentukan periodenya.
  date?: Date;
};

export async function nextDocumentNumber(tx: Transaction, options: DocumentNumberOptions) {
  const period = documentPeriod(options.reset, options.date ?? new Date());
  const [row] = await tx
    .insert(documentSequences)
    .values({
      tenantId: options.tenantId, // [multi-tenant]
      prefix: options.prefix,
      period,
      lastValue: 1,
    })
    .onConflictDoUpdate({
      target: [documentSequences.tenantId, documentSequences.prefix, documentSequences.period], // [multi-tenant]
      // [single-tenant] target: [documentSequences.prefix, documentSequences.period],
      set: { lastValue: sql`${documentSequences.lastValue} + 1` },
    })
    .returning({ value: documentSequences.lastValue });

  return formatDocumentNumber(options.prefix, period, row.value);
}

// "monthly" → "2026-12", "yearly" → "2026".
function documentPeriod(reset: DocumentReset, date: Date) {
  const { year, month } = zonedYearMonth(date);
  return reset === "monthly" ? `${year}-${String(month).padStart(2, "0")}` : String(year);
}

// ("INV", "2026-12", 7) → "INV-2026-12-0007".
export function formatDocumentNumber(prefix: string, period: string, value: number) {
  return `${prefix}-${period}-${String(value).padStart(4, "0")}`;
}
