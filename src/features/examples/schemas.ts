// Skema validasi form Example dan filter daftar. Field builder di lib/validation.ts
// sekaligus merapikan data (trim, isian kosong → null, angka tanpa titik ribuan).
//
// Referensi: node_modules/next/dist/docs/01-app/02-guides/forms.md (bagian "Form validation")

import { z } from "zod";
import { idParam, parseParam, type SearchParams } from "@/lib/filters";
import {
  enumField,
  optionalDateField,
  optionalIntegerField,
  optionalPhoneField,
  optionalTextField,
  rupiahField,
  textField,
} from "@/lib/validation";
import { EXAMPLE_CATEGORY_VALUES, type ExampleCategory, EXAMPLE_STATUS_VALUES, type ExampleStatus } from "./constants";

export const exampleSchema = z.object({
  name: textField("Nama", 100),
  category: enumField(EXAMPLE_CATEGORY_VALUES, "Kategori"),
  status: enumField(EXAMPLE_STATUS_VALUES, "Status"),
  amount: rupiahField("Nominal"),
  quantity: optionalIntegerField("Jumlah", { min: 0 }),
  dueDate: optionalDateField("Jatuh tempo"),
  contactPhone: optionalPhoneField("No. HP kontak"),
  isPriority: z.boolean(),
  notes: optionalTextField("Catatan", 500),
});

export type ExampleInput = z.infer<typeof exampleSchema>;

// id yang dikirim browser (hidden input / argumen action) juga wajib divalidasi.
export const exampleIdSchema = idParam;

// Filter daftar dari URL (/examples?category=...&status=...&active=1|0). Nilai tidak valid diabaikan.
export type ExampleFilters = {
  category?: ExampleCategory;
  status?: ExampleStatus;
  active?: "1" | "0";
};

export function parseExampleFilters(params: SearchParams): ExampleFilters {
  return {
    category: parseParam(z.enum(EXAMPLE_CATEGORY_VALUES), params.category),
    status: parseParam(z.enum(EXAMPLE_STATUS_VALUES), params.status),
    active: parseParam(z.enum(["1", "0"]), params.active),
  };
}
