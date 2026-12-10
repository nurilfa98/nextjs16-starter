// Form tambah (tanpa `example`) dan ubah (dengan `example`) example.
// onSubmit + startTransition, bukan <form action>: isian tidak hilang saat validasi gagal
// (penjelasan di features/users/components/user-create-form.tsx).

"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, type FormEvent } from "react";
import { DatePicker } from "@/components/date-picker";
import { NumberInput } from "@/components/number-input";
import { OptionSelect } from "@/components/option-select";
import { PhoneInput } from "@/components/phone-input";
import { RupiahInput } from "@/components/rupiah-input";
import { TextField } from "@/components/text-field";
import { ButtonCancel, ButtonSave, FormActions } from "@/components/form-buttons";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useActionResult } from "@/hooks/use-action-result";
import { notify } from "@/lib/notify";
import { createExample, updateExample } from "../actions";
import { EXAMPLE_CATEGORY_OPTIONS, EXAMPLE_STATUS_OPTIONS } from "../constants";
import type { ExampleItem } from "../queries";

export function ExampleForm({ example }: { example?: ExampleItem }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(example ? updateExample : createExample, undefined);

  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  useActionResult(state, (result) => {
    if (!result.success) {
      if (!result.fieldErrors) notify.error(result.message);
      return;
    }
    if (example) {
      notify.success("Perubahan disimpan.");
      return;
    }
    notify.success("Example ditambahkan.", {
      action: { label: "Lihat detail", onClick: () => router.push(`/examples/${result.data.id}`) },
    });
    router.push("/examples");
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit}>
      {example && <input type="hidden" name="id" value={example.id} />}
      {/* HP satu kolom; tablet & desktop dua kolom, urutan Tab kiri → kanan → baris berikutnya. */}
      <FieldGroup className="sm:grid sm:grid-cols-2 sm:items-start">
        <TextField
          name="name"
          label="Nama"
          defaultValue={example?.name ?? ""}
          maxLength={100}
          autoComplete="off"
          required
          error={fieldError("name")}
        />
        <Field data-invalid={!!fieldError("category")}>
          <FieldLabel htmlFor="category">Kategori</FieldLabel>
          <OptionSelect
            id="category"
            name="category"
            options={EXAMPLE_CATEGORY_OPTIONS}
            defaultValue={example?.category ?? "GOODS"}
            required
            aria-invalid={!!fieldError("category")}
          />
          <FieldError>{fieldError("category")}</FieldError>
        </Field>
        <Field data-invalid={!!fieldError("status")}>
          <FieldLabel htmlFor="status">Status</FieldLabel>
          <OptionSelect
            id="status"
            name="status"
            options={EXAMPLE_STATUS_OPTIONS}
            defaultValue={example?.status ?? "DRAFT"}
            required
            aria-invalid={!!fieldError("status")}
          />
          <FieldError>{fieldError("status")}</FieldError>
        </Field>
        <Field data-invalid={!!fieldError("amount")}>
          <FieldLabel htmlFor="amount">Nominal</FieldLabel>
          <RupiahInput
            id="amount"
            name="amount"
            defaultValue={example?.amount}
            required
            aria-invalid={!!fieldError("amount")}
          />
          <FieldError>{fieldError("amount")}</FieldError>
        </Field>
        <Field data-invalid={!!fieldError("quantity")}>
          <FieldLabel htmlFor="quantity">Jumlah</FieldLabel>
          <NumberInput
            id="quantity"
            name="quantity"
            defaultValue={example?.quantity}
            min={0}
            thousandSeparator
            aria-invalid={!!fieldError("quantity")}
          />
          <FieldError>{fieldError("quantity")}</FieldError>
        </Field>
        <Field data-invalid={!!fieldError("dueDate")}>
          <FieldLabel htmlFor="dueDate">Jatuh tempo</FieldLabel>
          <DatePicker
            id="dueDate"
            name="dueDate"
            defaultValue={example?.dueDate ?? ""}
            aria-invalid={!!fieldError("dueDate")}
          />
          <FieldError>{fieldError("dueDate")}</FieldError>
        </Field>
        <PhoneInput
          name="contactPhone"
          label="No. HP kontak"
          defaultValue={example?.contactPhone}
          error={fieldError("contactPhone")}
        />
        <Field orientation="horizontal" className="sm:mt-7 sm:h-8">
          {/* key: dipasang ulang saat nilai tersimpan berubah; Base UI menolak defaultChecked yang berubah. */}
          <Checkbox
            key={String(example?.isPriority ?? false)}
            id="isPriority"
            name="isPriority"
            defaultChecked={example?.isPriority ?? false}
          />
          <FieldLabel htmlFor="isPriority">Prioritas</FieldLabel>
        </Field>
        <Field data-invalid={!!fieldError("notes")} className="sm:col-span-2">
          <FieldLabel htmlFor="notes">Catatan</FieldLabel>
          <Textarea
            id="notes"
            name="notes"
            defaultValue={example?.notes ?? ""}
            maxLength={500}
            aria-invalid={!!fieldError("notes")}
          />
          <FieldError>{fieldError("notes")}</FieldError>
        </Field>

        <FormActions>
          {!example && <ButtonCancel href="/examples" />}
          <ButtonSave pending={pending}>{example ? "Simpan perubahan" : "Simpan"}</ButtonSave>
        </FormActions>
      </FieldGroup>
    </form>
  );
}
