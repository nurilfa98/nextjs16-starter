// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Skema validasi form usaha (tambah & ubah). Selain memvalidasi, skema
// merapikan data (trim, string kosong → NULL, nomor HP ke format 62...).

import { z } from "zod";
import { normalizeIndonesianPhone } from "@/lib/phone";

const name = z.string().trim().min(2, "Nama minimal 2 karakter").max(100, "Nama maksimal 100 karakter");

// Kolom opsional: string kosong dari form disimpan sebagai NULL.
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .transform((value) => value || null);

const phoneNumber = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (!value) return null;
    const normalized = normalizeIndonesianPhone(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid. Contoh: 0812-3456-7890" });
      return z.NEVER;
    }
    return normalized;
  });

export const tenantSchema = z.object({
  name,
  businessType: optionalText(100, "Jenis usaha"),
  address: optionalText(255, "Alamat"),
  phoneNumber,
});

// id usaha yang dikirim dari browser (form/event handler) wajib divalidasi.
export const tenantIdSchema = z.string().min(1).max(36);
