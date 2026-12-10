// Form ubah data & role pengguna oleh pengelola (permission user:manage).
// Polanya sama dengan user-create-form.tsx (onSubmit + startTransition agar
// isian tidak hilang saat validasi gagal). Hasil simpan tampil sebagai toast.

"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { PhoneInput } from "@/components/phone-input";
import { TextField } from "@/components/text-field";
import { ButtonSave, FormActions } from "@/components/form-buttons";
import { FieldGroup } from "@/components/ui/field";
import { useActionResult } from "@/hooks/use-action-result";
import type { Role } from "@/lib/auth/roles";
import { notify } from "@/lib/notify";
import { updateUser } from "../actions";
import type { UserDetail } from "../queries";
import { RoleField } from "./role-field";

export function UserEditForm({ user, roles }: { user: UserDetail; roles?: readonly Role[] }) {
  const [state, formAction, pending] = useActionState(updateUser, undefined);

  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  useActionResult(state, (result) => {
    if (result.success) notify.success("Perubahan disimpan.");
    else if (!result.fieldErrors) notify.error(result.message);
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="hidden" name="userId" value={user.id} />
      {/* HP satu kolom; tablet & desktop dua kolom, urutan Tab kiri → kanan → baris berikutnya. */}
      <FieldGroup className="sm:grid sm:grid-cols-2 sm:items-start">
        <TextField
          name="fullName"
          label="Nama lengkap"
          defaultValue={user.fullName}
          autoComplete="off"
          required
          error={fieldError("fullName")}
        />
        <TextField
          name="email"
          label="Email"
          type="email"
          defaultValue={user.email}
          autoComplete="off"
          description="Mengubah email mengeluarkan pengguna dari semua perangkat, dan email lama diberi tahu."
          required
          error={fieldError("email")}
        />
        <PhoneInput
          name="phoneNumber"
          label="Nomor HP"
          defaultValue={user.phoneNumber}
          error={fieldError("phoneNumber")}
        />
        <RoleField roles={roles} defaultValue={user.role} error={fieldError("role")} />

        <FormActions>
          <ButtonSave pending={pending}>{"Simpan perubahan"}</ButtonSave>
        </FormActions>
      </FieldGroup>
    </form>
  );
}
