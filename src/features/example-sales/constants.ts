// Nilai tetap modul Example Penjualan. Nilai yang sama ditulis di CHECK constraint
// tabel example_sales (src/lib/db/schema.ts): ubah keduanya bersamaan, lalu pnpm db:generate.

import type { Tone } from "@/components/tone-badge";

// Alur status: DRAFT (bebas diubah/dihapus) → FINAL (terkunci, bernomor) → CANCELLED (beralasan).
export const EXAMPLE_SALE_STATUS_VALUES = ["DRAFT", "FINAL", "CANCELLED"] as const;
export type ExampleSaleStatus = (typeof EXAMPLE_SALE_STATUS_VALUES)[number];

export const EXAMPLE_SALE_STATUS_LABELS: Record<ExampleSaleStatus, string> = {
  DRAFT: "Draf",
  FINAL: "Final",
  CANCELLED: "Batal",
};

// Warna badge (arti warna: components/tone-badge.tsx).
export const EXAMPLE_SALE_STATUS_TONES: Record<ExampleSaleStatus, Tone> = {
  DRAFT: "pending",
  FINAL: "success",
  CANCELLED: "danger",
};

export const MAX_SALE_ITEMS = 100;
