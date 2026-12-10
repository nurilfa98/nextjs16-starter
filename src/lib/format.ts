const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
});

// Nominal di database disimpan dalam rupiah (lihat lib/db/schema.ts).
export function formatRupiah(amount: number) {
  return rupiah.format(amount);
}

const dateOnlyFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

// "2026-10-24" (tanggal tanpa jam, misal tanggal nota, kolom `date`) → "24 Okt 2026".
// Diformat dalam UTC karena teksnya sudah berupa tanggal kalender; memakai zona waktu
// lain bisa menggeser tanggalnya sehari. Aman untuk Client Component.
export function formatDateOnly(value: string) {
  return dateOnlyFormat.format(new Date(`${value}T00:00:00Z`));
}

// Angka bulat dengan titik ribuan: 1500 → "1.500".
export function formatNumber(value: number) {
  return value.toLocaleString("id-ID");
}

const compactNumber = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

// Rupiah ringkas untuk label grafik yang sempit: "Rp 12,5 jt", "Rp 850 rb".
export function formatRupiahCompact(amount: number) {
  return `${amount < 0 ? "-" : ""}Rp ${compactNumber.format(Math.abs(amount))}`;
}

// Nama bulan, indeks 0 = Januari. Untuk pilihan filter bulan.
export const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;
