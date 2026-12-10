// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Form tambah & ubah usaha. Polanya sama dengan features/users/components/user-create-form.tsx
// (onSubmit + startTransition agar isian tidak hilang saat validasi gagal).
// Tanpa `tenant` = tambah (setelah berhasil membuka detail usaha), dengan `tenant` = ubah.

"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, type FormEvent } from "react";
import { PhoneInput } from "@/components/phone-input";
import { TextField } from "@/components/text-field";
import { ButtonCancel, ButtonSave, FormActions } from "@/components/form-buttons";
import { FieldGroup } from "@/components/ui/field";
import { useActionResult } from "@/hooks/use-action-result";
import { notify } from "@/lib/notify";
import { TENANT_LABEL } from "@/lib/tenancy";
import { createTenant, updateTenant } from "../actions";
import type { TenantListItem } from "../queries";

export function TenantForm({ tenant }: { tenant?: TenantListItem }) {
  const router = useRouter();
  const [createState, createAction, createPending] = useActionState(createTenant, undefined);
  const [updateState, updateAction, updatePending] = useActionState(updateTenant, undefined);

  const state = tenant ? updateState : createState;
  const pending = tenant ? updatePending : createPending;
  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  useActionResult(createState, (result) => {
    if (!result.success) {
      if (!result.fieldErrors) notify.error(result.message);
      return;
    }
    notify.success(`${TENANT_LABEL} ditambahkan. Buka ${TENANT_LABEL.toLowerCase()} ini untuk menambah akun admin.`);
    router.push(`/tenants/${result.data.id}`);
  });
  useActionResult(updateState, (result) => {
    if (result.success) notify.success("Perubahan disimpan.");
    else if (!result.fieldErrors) notify.error(result.message);
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => (tenant ? updateAction(formData) : createAction(formData)));
  }

  return (
    <form onSubmit={handleSubmit}>
      {tenant && <input type="hidden" name="tenantId" value={tenant.id} />}
      {/* HP satu kolom; tablet & desktop dua kolom, urutan Tab kiri → kanan → baris berikutnya. */}
      <FieldGroup className="sm:grid sm:grid-cols-2 sm:items-start">
        <TextField
          name="name"
          label={`Nama ${TENANT_LABEL.toLowerCase()}`}
          autoComplete="off"
          required
          defaultValue={tenant?.name}
          error={fieldError("name")}
        />
        <TextField
          name="businessType"
          label="Jenis usaha"
          autoComplete="off"
          placeholder="Contoh: Toko kelontong"
          defaultValue={tenant?.businessType ?? ""}
          error={fieldError("businessType")}
        />
        <TextField
          name="address"
          label="Alamat"
          autoComplete="off"
          defaultValue={tenant?.address ?? ""}
          error={fieldError("address")}
        />
        <PhoneInput
          name="phoneNumber"
          label="Nomor HP"
          defaultValue={tenant?.phoneNumber ?? ""}
          error={fieldError("phoneNumber")}
        />

        <FormActions>
          {!tenant && <ButtonCancel href="/tenants" />}
          <ButtonSave pending={pending} />
        </FormActions>
      </FieldGroup>
    </form>
  );
}
