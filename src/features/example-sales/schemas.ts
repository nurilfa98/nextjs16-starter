// Skema validasi form Example Penjualan dan filter daftar.
//
// Baris barang dikirim sebagai satu isian JSON (`items`), karena jumlah barisnya bebas.
// Total TIDAK diterima dari browser: dihitung ulang di server (service.ts).

import { z } from "zod";
import { idParam, parseParam, type SearchParams } from "@/lib/filters";
import { dateField, optionalTextField, textField } from "@/lib/validation";
import { EXAMPLE_SALE_STATUS_VALUES, MAX_SALE_ITEMS, type ExampleSaleStatus } from "./constants";
import { saleTotal } from "./service";

const MAX_RUPIAH = 999_999_999_999;

const INCOMPLETE = "Lengkapi barang, jumlah, dan harga di setiap baris";

const saleItemSchema = z.object({
  exampleId: z.string(INCOMPLETE).min(1, INCOMPLETE).max(36, INCOMPLETE),
  quantity: z.number(INCOMPLETE).int(INCOMPLETE).min(1, "Jumlah minimal 1").max(1_000_000, "Jumlah terlalu besar"),
  unitPrice: z.number(INCOMPLETE).int(INCOMPLETE).min(0, INCOMPLETE).max(MAX_RUPIAH, "Harga terlalu besar"),
});

export const exampleSaleSchema = z.object({
  saleDate: dateField("Tanggal"),
  customerName: textField("Pelanggan", 100),
  notes: optionalTextField("Catatan", 500),
  items: z
    .array(saleItemSchema, INCOMPLETE)
    .min(1, "Isi minimal satu barang")
    .max(MAX_SALE_ITEMS, `Maksimal ${MAX_SALE_ITEMS} baris barang`)
    .refine((items) => saleTotal(items) <= MAX_RUPIAH, "Total terlalu besar"),
});

export type ExampleSaleInput = z.infer<typeof exampleSaleSchema>;

export const exampleSaleIdSchema = idParam;
export const cancelReasonSchema = textField("Alasan", 500);

// Filter daftar dari URL (/example-sales?month=2026-12&status=...). Transaksi terus bertambah,
// jadi daftar selalu dibatasi satu bulan (bawaan: bulan berjalan).
export type ExampleSaleFilters = {
  month: string;
  status?: ExampleSaleStatus;
};

export function parseExampleSaleFilters(params: SearchParams, currentMonth: string): ExampleSaleFilters {
  return {
    month: parseParam(z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/), params.month) ?? currentMonth,
    status: parseParam(z.enum(EXAMPLE_SALE_STATUS_VALUES), params.status),
  };
}
