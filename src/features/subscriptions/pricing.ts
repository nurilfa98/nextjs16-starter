// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Aturan harga & tampilan paket langganan. Fungsi murni, dipakai server dan
// browser, sehingga angka yang dilihat admin platform sama dengan yang ditagih.
// Aturan akses (masa gratis, kunci) ada di lib/subscription-access.ts.
//
// Rumus harga paket (standar maupun harga khusus per usaha):
//
//   paket N bulan = harga per bulan × N × (100 − diskon N bulan) / 100

import type { PlanMonths } from "./constants";

export type Pricing = {
  monthlyPrice: number; // 0 = paket belum dijual
  discount6: number; // persen
  discount12: number; // persen
};

export function discountOf(pricing: Pricing, months: PlanMonths) {
  return months === 6 ? pricing.discount6 : months === 12 ? pricing.discount12 : 0;
}

export function planPrice(pricing: Pricing, months: PlanMonths) {
  return Math.round((pricing.monthlyPrice * months * (100 - discountOf(pricing, months))) / 100);
}

// Kebalikan planPrice: diskon (%) yang menghasilkan harga `total` untuk paket
// N bulan, dibulatkan & dibatasi 0–90. Dipakai mengisi awal form harga khusus
// dari harga per periode yang tersimpan.
export function discountFromPrice(monthlyPrice: number, total: number, months: PlanMonths) {
  if (monthlyPrice <= 0 || months === 1) return 0;
  const discount = Math.round(100 - (total * 100) / (monthlyPrice * months));
  return Math.min(90, Math.max(0, discount));
}

// Setara per bulan, dibulatkan ke rupiah.
export function monthlyEquivalent(price: number, months: PlanMonths) {
  return Math.round(price / months);
}

// Hemat berapa persen dibanding membayar bulanan selama periode yang sama.
// null bila harga bulanan belum diatur atau paket ini tidak lebih murah.
export function savingsPercent(price: number, months: PlanMonths, monthlyPrice: number) {
  if (months === 1 || monthlyPrice <= 0) return null;
  const full = monthlyPrice * months;
  if (price >= full) return null;
  return Math.round(((full - price) / full) * 100);
}
