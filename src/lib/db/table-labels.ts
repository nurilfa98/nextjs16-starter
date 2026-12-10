// Nama tabel → sebutan di UI, untuk pesan "masih dipakai di data <sebutan>" saat
// hapus ditolak foreign key (inUseResult di lib/action-helpers.ts). Generator
// (pnpm gen:feature) menambah baris di atas penanda.

export const TABLE_LABELS: Record<string, string> = {
  examples: "Example", // [example]
  example_sales: "Example Penjualan", // [example]
  example_sale_items: "Example Penjualan", // [example]
  // [gen:table-labels]
};
