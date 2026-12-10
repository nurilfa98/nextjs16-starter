// Hitungan murni penjualan. Dipakai form (tampilan) dan Server Action (yang disimpan),
// supaya angka di layar selalu sama dengan angka di database.

type Line = { quantity: number | null; unitPrice: number | null };

export function lineSubtotal(line: Line) {
  return (line.quantity ?? 0) * (line.unitPrice ?? 0);
}

export function saleTotal(lines: Line[]) {
  return lines.reduce((sum, line) => sum + lineSubtotal(line), 0);
}
