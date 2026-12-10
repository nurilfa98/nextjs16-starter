// Nilai tetap modul Example. Nilai yang sama ditulis di CHECK constraint
// tabel examples (src/lib/db/schema.ts): ubah keduanya bersamaan, lalu pnpm db:generate.

import type { Tone } from "@/components/tone-badge";

// Kategori
export const EXAMPLE_CATEGORY_VALUES = ["GOODS", "SERVICE"] as const;
export type ExampleCategory = (typeof EXAMPLE_CATEGORY_VALUES)[number];

export const EXAMPLE_CATEGORY_LABELS: Record<ExampleCategory, string> = {
  GOODS: "Barang",
  SERVICE: "Jasa",
};

export const EXAMPLE_CATEGORY_OPTIONS = EXAMPLE_CATEGORY_VALUES.map((value) => ({
  value,
  label: EXAMPLE_CATEGORY_LABELS[value],
}));

// Status
export const EXAMPLE_STATUS_VALUES = ["DRAFT", "ACTIVE", "DONE"] as const;
export type ExampleStatus = (typeof EXAMPLE_STATUS_VALUES)[number];

export const EXAMPLE_STATUS_LABELS: Record<ExampleStatus, string> = {
  DRAFT: "Draf",
  ACTIVE: "Berjalan",
  DONE: "Selesai",
};

// Warna badge (arti warna: components/tone-badge.tsx).
export const EXAMPLE_STATUS_TONES: Record<ExampleStatus, Tone> = {
  DRAFT: "pending",
  ACTIVE: "active",
  DONE: "success",
};

export const EXAMPLE_STATUS_OPTIONS = EXAMPLE_STATUS_VALUES.map((value) => ({
  value,
  label: EXAMPLE_STATUS_LABELS[value],
}));
