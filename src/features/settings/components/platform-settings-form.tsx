// [multi-tenant] Seluruh folder features/settings khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Form Pengaturan platform bagian "Masa gratis & kontak": masa gratis usaha baru
// dan WhatsApp admin platform. Rekening bank diatur terpisah
// (bank-accounts-manager.tsx), QRIS di qris-image-form.tsx. onSubmit +
// useActionState agar isian tidak hilang saat validasi gagal.

"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { NumberInput } from "@/components/number-input";
import { PhoneInput } from "@/components/phone-input";
import { ButtonSave } from "@/components/form-buttons";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { useActionResult } from "@/hooks/use-action-result";
import { notify } from "@/lib/notify";
import type { PlatformSettings } from "@/lib/platform-settings";
import { TENANT_LABEL } from "@/lib/tenancy";
import { updatePlatformSettings } from "../actions";

export function PlatformSettingsForm({ settings }: { settings: PlatformSettings }) {
  const [state, formAction, pending] = useActionState(updatePlatformSettings, undefined);
  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];
  const noun = TENANT_LABEL.toLowerCase();

  useActionResult(state, (result) => {
    if (result.success) notify.success("Pengaturan platform disimpan.");
    else if (!result.fieldErrors) notify.error(result.message);
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl">
      <FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
          <DaysField
            name="freeDays"
            label={`Masa gratis ${noun} baru`}
            defaultValue={settings.freeDays}
            max={365}
            description={`Berlaku untuk ${noun} yang dibuat setelah ini.`}
            error={fieldError("freeDays")}
          />
        </div>
        <PhoneInput
          name="adminPhone"
          label="WhatsApp admin platform"
          defaultValue={settings.adminPhone}
          description="Menerima kabar klaim pembayaran dari admin usaha."
          className="max-w-60 tabular-nums"
          error={fieldError("adminPhone")}
        />
        <Field orientation="horizontal">
          <ButtonSave pending={pending}>{"Simpan pengaturan"}</ButtonSave>
        </Field>
      </FieldGroup>
    </form>
  );
}

function DaysField({
  name,
  label,
  defaultValue,
  max,
  description,
  error,
}: {
  name: string;
  label: string;
  defaultValue: number;
  max: number;
  description: string;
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
          max={max}
          className="w-24 tabular-nums"
          aria-invalid={!!error}
          required
        />
        <span className="text-sm text-muted-foreground">hari</span>
      </div>
      <FieldDescription>{description}</FieldDescription>
      <FieldError>{error}</FieldError>
    </Field>
  );
}
