// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Form harga paket: harga per bulan + diskon 6 bulan & 1 tahun. Harga 6 bulan &
// 1 tahun TIDAK diketik, melainkan dihitung otomatis (pricing.ts) dan ditampilkan
// di tabel simulasi yang berubah langsung saat mengetik. Satu komponen untuk dua
// pemakaian:
//
// - Standar (Pengaturan platform): tanpa `tenantId`. Harga per bulan 0 = paket belum
//   dijual, admin usaha tidak bisa memilihnya.
// - Harga khusus (detail usaha): dengan `tenantId` + `standard` (pembanding). Paket
//   yang hasilnya sama dengan harga standar tidak disimpan sebagai harga khusus.

"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { NumberInput } from "@/components/number-input";
import { RupiahInput } from "@/components/rupiah-input";
import { TextField } from "@/components/text-field";
import { ButtonSave } from "@/components/form-buttons";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { useActionResult } from "@/hooks/use-action-result";
import { formatRupiah } from "@/lib/format";
import { notify } from "@/lib/notify";
import { saveTenantPlanPrices, updatePlanPrices } from "../actions";
import { PLAN_LABELS, PLAN_MONTHS } from "../constants";
import { discountOf, planPrice, type Pricing } from "../pricing";

type Props = {
  pricing: Pricing;
  // Mode harga khusus usaha.
  tenantId?: string;
  note?: string | null;
  // Harga standar tiap periode, untuk dibandingkan di tabel (hanya mode harga khusus).
  standard?: { months: (typeof PLAN_MONTHS)[number]; price: number }[];
};

export function PlanPricesForm({ pricing, tenantId, note, standard }: Props) {
  const [state, formAction, pending] = useActionState(tenantId ? saveTenantPlanPrices : updatePlanPrices, undefined);
  const [values, setValues] = useState(pricing);
  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  useActionResult(state, (result) => {
    if (result.success) notify.success(tenantId ? "Harga khusus disimpan." : "Harga paket disimpan.");
    else if (!result.fieldErrors) notify.error(result.message);
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit}>
      {tenantId && <input type="hidden" name="tenantId" value={tenantId} />}
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field data-invalid={!!fieldError("monthlyPrice")}>
            <FieldLabel htmlFor="monthlyPrice">Harga per bulan</FieldLabel>
            <RupiahInput
              id="monthlyPrice"
              name="monthlyPrice"
              defaultValue={pricing.monthlyPrice}
              onValueChange={(value) => setValues((current) => ({ ...current, monthlyPrice: value ?? 0 }))}
              aria-invalid={!!fieldError("monthlyPrice")}
              required
            />
            <FieldDescription>{tenantId ? "Menggantikan harga standar." : "0 = paket belum dijual."}</FieldDescription>
            <FieldError>{fieldError("monthlyPrice")}</FieldError>
          </Field>
          <PercentField
            name="discount6"
            label="Diskon 6 bulan"
            defaultValue={pricing.discount6}
            onValueChange={(value) => setValues((current) => ({ ...current, discount6: value }))}
            error={fieldError("discount6")}
          />
          <PercentField
            name="discount12"
            label="Diskon 1 tahun"
            defaultValue={pricing.discount12}
            onValueChange={(value) => setValues((current) => ({ ...current, discount12: value }))}
            error={fieldError("discount12")}
          />
        </div>
        {tenantId && (
          <TextField
            name="note"
            label="Catatan"
            defaultValue={note ?? ""}
            placeholder="Contoh: negosiasi 12 Nov 2026"
            autoComplete="off"
            error={fieldError("note")}
          />
        )}

        <PricingPreview pricing={values} standard={standard} />

        <Field orientation="horizontal">
          <ButtonSave pending={pending}>{tenantId ? "Simpan harga khusus" : "Simpan harga"}</ButtonSave>
        </Field>
      </FieldGroup>
    </form>
  );
}

// Tabel hasil kalkulasi: harga total paket 1/6/12 bulan, setara per bulan, dan
// diskonnya (dengan harga standar sebagai pembanding bila ada).
function PricingPreview({ pricing, standard }: { pricing: Pricing; standard?: Props["standard"] }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
      <p className="font-medium">Hasil kalkulasi otomatis</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">Paket</th>
              <th className="py-1 text-right font-normal">Harga total</th>
              <th className="py-1 text-right font-normal">Setara per bulan</th>
              {standard && <th className="py-1 text-right font-normal">Harga standar</th>}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {PLAN_MONTHS.map((months) => {
              const total = planPrice(pricing, months);
              const discount = discountOf(pricing, months);
              return (
                <tr key={months} className="border-t">
                  <td className="py-2">
                    {PLAN_LABELS[months]}
                    {discount > 0 && (
                      <span className="ml-1 text-xs text-emerald-700 dark:text-emerald-300">−{discount}%</span>
                    )}
                  </td>
                  <td className="py-2 text-right font-medium">{formatRupiah(total)}</td>
                  <td className="py-2 text-right text-muted-foreground">{formatRupiah(Math.round(total / months))}</td>
                  {standard && (
                    <td className="py-2 text-right text-muted-foreground">
                      {formatRupiah(standard.find((plan) => plan.months === months)?.price ?? 0)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Tagihan yang sudah dibuat tidak ikut berubah.</p>
    </div>
  );
}

function PercentField({
  name,
  label,
  defaultValue,
  onValueChange,
  error,
}: {
  name: string;
  label: string;
  defaultValue: number;
  onValueChange: (value: number) => void;
  error?: string;
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <NumberInput
          id={name}
          name={name}
          defaultValue={defaultValue}
          min={0}
          max={90}
          onChange={(value) => onValueChange(value ?? 0)}
          className="w-24 tabular-nums"
          aria-invalid={!!error}
          required
        />
        <span className="text-sm text-muted-foreground">%</span>
      </div>
      <FieldDescription>Dibanding membayar bulanan.</FieldDescription>
      <FieldError>{error}</FieldError>
    </Field>
  );
}
