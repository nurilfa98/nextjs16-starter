// Dropdown yang bisa dicari (SearchSelect): untuk pilihan yang banyak, misal produk atau
// pelanggan. Cara pakainya sama dengan OptionSelect (components/option-select.tsx), jadi
// keduanya bisa saling ditukar. Pilihan sedikit (± di bawah 10): tetap OptionSelect.
//
//   <SearchSelect id="customerId" name="customerId" options={customerOptions} required />
//
// - Ketik langsung di kotaknya untuk menyaring, panah + Enter untuk memilih.
// - Yang dikirim lewat `name` adalah `value` pilihan, bukan teks yang diketik. Teks yang tidak
//   dipilih dari daftar dikembalikan ke pilihan terakhir saat kotak ditinggalkan.
// - Tak terkendali (defaultValue) atau terkendali (value + onValueChange).
// - Tanpa `required`, pilihan bisa dikosongkan (tombol X atau hapus teksnya).
// - Ikut kembali ke defaultValue saat form di-reset.
// - Semua pilihan dikirim ke browser; yang digambar paling banyak MAX_VISIBLE sekaligus.

"use client";

import { useCallback, useRef, useState } from "react";
import type { SelectOption } from "@/components/option-select";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { useFormReset } from "@/hooks/use-form-reset";
import { cn } from "@/lib/utils";

const MAX_VISIBLE = 100;

export function SearchSelect({
  options,
  id,
  name,
  value,
  defaultValue = "",
  onValueChange,
  placeholder = "Ketik untuk mencari",
  emptyText = "Tidak ditemukan",
  required,
  disabled,
  className,
  "aria-invalid": invalid,
}: {
  options: SelectOption[];
  id?: string;
  name?: string;
  value?: string; // terkendali
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  emptyText?: string; // tampil bila tidak ada pilihan yang cocok
  required?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue);
  const wrapRef = useRef<HTMLDivElement>(null);
  const current = value ?? inner;
  const selected = options.find((option) => option.value === current) ?? null;

  const reset = useCallback(() => setInner(defaultValue), [defaultValue]);
  useFormReset(wrapRef, reset);

  return (
    <div ref={wrapRef} className="w-full">
      <Combobox
        name={name}
        items={options}
        value={selected}
        isItemEqualToValue={(item, other) => item.value === other.value}
        required={required}
        disabled={disabled}
        limit={MAX_VISIBLE}
        autoHighlight
        onValueChange={(next) => {
          const text = next?.value ?? "";
          setInner(text);
          onValueChange?.(text);
        }}
      >
        <ComboboxInput
          id={id}
          placeholder={placeholder}
          disabled={disabled}
          showClear={!required}
          aria-invalid={invalid}
          className={cn("w-full", className)}
        />
        <ComboboxContent>
          <ComboboxEmpty>{emptyText}</ComboboxEmpty>
          <ComboboxList>
            {(option: SelectOption) => (
              <ComboboxItem key={option.value} value={option}>
                {option.label}
              </ComboboxItem>
            )}
          </ComboboxList>
          {options.length > MAX_VISIBLE && (
            <p className="border-t px-2.5 py-1.5 text-xs text-muted-foreground">
              Tampil maksimal {MAX_VISIBLE} pilihan. Ketik untuk mencari.
            </p>
          )}
        </ComboboxContent>
      </Combobox>
    </div>
  );
}
