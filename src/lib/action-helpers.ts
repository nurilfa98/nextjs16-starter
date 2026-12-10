// Helper bersama untuk Server Action (features/*/actions.ts), supaya setiap fitur
// tidak menyalin ulang potongan yang sama. File ini BUKAN "use server": fungsinya
// dipanggil dari dalam action, tidak bisa dipanggil langsung dari browser.
//
//   const parsed = schema.safeParse(...);
//   if (!parsed.success) return invalidInput(parsed.error);
//   if (!can(user, "product:manage")) return FORBIDDEN;
//   const { oldValues, newValues } = diffValues(before, parsed.data);

import { z } from "zod";
import { TABLE_LABELS } from "@/lib/db/table-labels";

export const FORBIDDEN = { success: false, message: "Anda tidak memiliki akses." } as const;

// Validasi zod gagal: pesan umum + pesan per isian (tampil di bawah field form).
export function invalidInput(error: z.ZodError) {
  return {
    success: false as const,
    message: "Periksa kembali isian Anda.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

// Pesan error untuk satu isian, mis. nilai unik yang sudah dipakai.
export function fieldError(field: string, message: string) {
  return { success: false as const, message: "Periksa kembali isian Anda.", fieldErrors: { [field]: [message] } };
}

// Hapus ditolak database karena data masih dipakai tabel lain (referencingTable()
// di lib/db). `subject` mis. "Produk ini"; `canDeactivate` = modul punya Nonaktifkan.
//
//   catch (error) {
//     const table = referencingTable(error);
//     if (table !== null) return inUseResult("Produk ini", table, true);
//     throw error;
//   }
export function inUseResult(subject: string, table: string, canDeactivate = false) {
  const where = TABLE_LABELS[table] ? `data ${TABLE_LABELS[table]}` : "data lain";
  const hint = canDeactivate ? " Nonaktifkan bila tidak dipakai lagi." : " Hapus dulu data yang memakainya.";
  return { success: false as const, message: `${subject} masih dipakai di ${where}, jadi tidak bisa dihapus.${hint}` };
}

// Audit hanya mencatat field yang benar-benar berubah. Tanggal dibandingkan nilainya.
export function diffValues<T extends Record<string, unknown>>(before: Record<string, unknown>, next: T) {
  const oldValues: Record<string, unknown> = {};
  const newValues: Record<string, unknown> = {};
  for (const key of Object.keys(next)) {
    if (!sameValue(before[key], next[key])) {
      oldValues[key] = before[key];
      newValues[key] = next[key];
    }
  }
  return { oldValues, newValues };
}

function sameValue(a: unknown, b: unknown) {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}
