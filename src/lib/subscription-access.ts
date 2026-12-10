// [multi-tenant] Seluruh file ini khusus mode multi tenant (docs/MULTI-TENANT.md).
// Aturan akses usaha berdasarkan masa langganan (docs/MULTI-TENANT.md bagian 7).
// Tanpa masa tenggang: begitu lewat subscription_until, akses langsung dikunci.
// Di lib/ karena dipakai lib/auth/dal.ts (penentu akses) dan fitur
// subscriptions/tenants. Fungsi murni, tanpa database; boleh dipakai browser.

const DAY_MS = 24 * 60 * 60 * 1000;

export type TenantAccessStatus = "TRIAL" | "ACTIVE" | "EXPIRED";

export type TenantAccess = {
  status: TenantAccessStatus;
  until: Date; // akhir masa gratis/langganan (tenants.subscription_until)
  // Hari tersisa sampai `until` (negatif bila sudah lewat), dibulatkan ke atas.
  daysLeft: number;
  // true = sudah lewat `until`: Admin usaha hanya bisa membuka halaman Langganan,
  // Pengguna biasa tidak bisa login.
  locked: boolean;
  // true bila perlu spanduk pengingat (H-7 sebelum `until`).
  needsReminder: boolean;
};

// Spanduk pengingat mulai tampil H-7 sebelum masa berakhir.
export const REMINDER_DAYS = 7;

// `hasPaid` = pernah ada tagihan lunas (membedakan TRIAL vs ACTIVE; hanya
// untuk label, tidak memengaruhi akses).
export function getTenantAccess({
  subscriptionUntil,
  hasPaid,
  now = new Date(),
}: {
  subscriptionUntil: Date;
  hasPaid: boolean;
  now?: Date;
}): TenantAccess {
  const daysLeft = Math.ceil((subscriptionUntil.getTime() - now.getTime()) / DAY_MS);
  const locked = now > subscriptionUntil;
  const status: TenantAccessStatus = locked ? "EXPIRED" : hasPaid ? "ACTIVE" : "TRIAL";
  return {
    status,
    until: subscriptionUntil,
    daysLeft,
    locked,
    needsReminder: !locked && daysLeft <= REMINDER_DAYS,
  };
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

// Tambah bulan kalender; tanggal 31 → akhir bulan tujuan bila tidak ada.
export function addMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

// Periode langganan baru: mulai dari akhir langganan yang sedang berjalan
// bila masih di masa depan (bayar lebih awal tidak rugi), bila sudah lewat
// mulai dari sekarang .
export function nextPeriod(currentUntil: Date, months: number, now = new Date()) {
  const startsAt = currentUntil > now ? currentUntil : now;
  return { startsAt, endsAt: addMonths(startsAt, months) };
}
