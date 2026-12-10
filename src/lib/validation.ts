// Field zod yang dipakai berulang di banyak form. Setiap field menerima teks dari
// FormData lalu MERAPIKANNYA sebelum disimpan (trim, email huruf kecil, nomor HP ke
// 62..., angka tanpa titik ribuan). Field opsional mengubah isian kosong menjadi
// `null`, sehingga kolom database berisi NULL, bukan string kosong.
//
//   export const productSchema = z.object({
//     name: textField("Nama", 100),
//     price: rupiahField("Harga"),
//     notes: optionalTextField("Catatan", 500),
//   });
//
// Input nominal di form menampilkan pemisah ribuan ("18.500"), jadi server
// membuang semua karakter selain angka sebelum validasi. Nominal selalu
// bilangan bulat (rupiah penuh).

import { z } from "zod";
import { normalizeIndonesianPhone } from "@/lib/phone";

const MAX_RUPIAH = 999_999_999_999; // 999 miliar
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Teks wajib, dipangkas spasinya.
export function textField(label: string, max = 100) {
  return z.string().trim().min(1, `${label} wajib diisi`).max(max, `${label} maksimal ${max} karakter`);
}

// Teks opsional: kosong → null.
export function optionalTextField(label: string, max = 100) {
  return z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .transform((value) => value || null);
}

export function emailField(label = "Email") {
  return z
    .string()
    .trim()
    .toLowerCase()
    .min(1, `${label} wajib diisi`)
    .max(100, `${label} maksimal 100 karakter`)
    .pipe(z.email("Format email tidak valid"));
}

export function optionalEmailField(label = "Email") {
  return z
    .string()
    .trim()
    .toLowerCase()
    .max(100, `${label} maksimal 100 karakter`)
    .refine((value) => !value || z.email().safeParse(value).success, "Format email tidak valid")
    .transform((value) => value || null);
}

// Nomor HP Indonesia → "62812...". Pesan contoh mengikuti components/phone-input.tsx.
export function phoneField(label = "Nomor HP") {
  return optionalPhoneField(label).pipe(z.string(`${label} wajib diisi`));
}

export function optionalPhoneField(label = "Nomor HP") {
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (!value) return null;
      const normalized = normalizeIndonesianPhone(value);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: `${label} tidak valid. Contoh: 0812-3456-7890` });
        return z.NEVER;
      }
      return normalized;
    });
}

// Tanggal kalender "YYYY-MM-DD" (DatePicker, kolom PostgreSQL `date`).
export function dateField(label: string) {
  return optionalDateField(label).pipe(z.string(`${label} wajib diisi`));
}

export function optionalDateField(label: string) {
  return z
    .string()
    .trim()
    .refine(
      (value) => !value || (DATE_PATTERN.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))),
      `${label} tidak valid`,
    )
    .transform((value) => value || null);
}

// Pilihan dari daftar tetap (status, jenis, kategori).
export function enumField<const T extends readonly [string, ...string[]]>(values: T, label: string) {
  return z.enum(values, `Pilih ${label.toLowerCase()}`);
}

export function optionalEnumField<const T extends readonly [string, ...string[]]>(values: T, label: string) {
  return z
    .string()
    .transform((value) => value || null)
    .pipe(z.enum(values, `Pilih ${label.toLowerCase()}`).nullable());
}

// Id data lain (foreign key) yang dipilih dari dropdown. Keberadaannya (dan usahanya,
// di mode multi tenant) tetap WAJIB dicek di Server Action.
export function idField(label: string) {
  return z.string().trim().min(1, `Pilih ${label.toLowerCase()}`).max(36);
}

export function optionalIdField(label: string) {
  return z
    .string()
    .trim()
    .max(36, `${label} tidak valid`)
    .transform((value) => value || null);
}

// Bilangan bulat opsional dari NumberInput ("1500"); kosong → null.
export function optionalIntegerField(
  label: string,
  { min = 0, max = 1_000_000_000 }: { min?: number; max?: number } = {},
) {
  return z
    .string()
    .transform((value) => value.trim().replace(/[.\s]/g, ""))
    .refine((value) => !value || /^-?\d+$/.test(value), `${label} harus angka bulat`)
    .transform((value) => (value ? Number(value) : null))
    .pipe(z.number().int().min(min, `${label} minimal ${min}`).max(max, `${label} terlalu besar`).nullable());
}

// Nominal rupiah opsional ("Rp 18.500" → 18500); kosong → null.
export function optionalRupiahField(label: string) {
  return z
    .string()
    .transform((value) => value.replace(/\D/g, ""))
    .transform((value) => (value ? Number(value) : null))
    .pipe(z.number().int().max(MAX_RUPIAH, `${label} terlalu besar`).nullable());
}

// "Rp 18.500" → 18500. min bawaan 0.
export function rupiahField(label: string, { min = 0 }: { min?: number } = {}) {
  return z
    .string()
    .transform((value) => value.replace(/\D/g, ""))
    .pipe(z.string().min(1, `${label} wajib diisi`))
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(min, min > 0 ? `${label} minimal ${min.toLocaleString("id-ID")}` : `${label} tidak boleh negatif`)
        .max(MAX_RUPIAH, `${label} terlalu besar`),
    );
}

// Bilangan bulat dari input teks; kosong = error.
export function integerField(label: string, { min = 0, max = 1_000_000_000 }: { min?: number; max?: number } = {}) {
  return z
    .string()
    .transform((value) => value.trim().replace(/[.\s]/g, ""))
    .pipe(
      z
        .string()
        .min(1, `${label} wajib diisi`)
        .regex(/^-?\d+$/, `${label} harus angka bulat`),
    )
    .transform(Number)
    .pipe(z.number().int().min(min, `${label} minimal ${min}`).max(max, `${label} terlalu besar`));
}
