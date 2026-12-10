// Form tambah pengguna: cukup mengisi nama, email, nomor HP (opsional), dan
// role. Password sementara dibuat sistem dan dikirim ke email pengguna.
// Setelah berhasil, kembali ke daftar /users dan toast singkat memberi tahu
// apakah email password sementara terkirim (dengan tombol "Lihat detail").
//
// Kenapa memakai onSubmit, bukan <form action={formAction}>?
// Dengan `action`, React mengosongkan form setelah Server Action selesai,
// termasuk saat validasi GAGAL, sehingga admin harus mengetik ulang semuanya.
// Dengan onSubmit + startTransition, isian tetap ada saat ada error.
//
// Referensi:
// - https://react.dev/reference/react-dom/components/form (bagian "Handle form submission")
// - https://react.dev/reference/react/useActionState

"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, type FormEvent } from "react";
import { PhoneInput } from "@/components/phone-input";
import { TextField } from "@/components/text-field";
import { ButtonCancel, ButtonSave, FormActions } from "@/components/form-buttons";
import { FieldGroup } from "@/components/ui/field";
import { useActionResult } from "@/hooks/use-action-result";
import type { Role } from "@/lib/auth/roles";
import { notify } from "@/lib/notify";
import { createUser, type CreateUserResult } from "../actions";
import { RoleField } from "./role-field";

export function UserCreateForm({ roles }: { roles?: readonly Role[] }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(createUser, undefined);

  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  useActionResult(state, (result) => {
    if (!result.success) {
      if (!result.fieldErrors) notify.error(result.message);
      return;
    }
    showCreatedToast(result.data, () => router.push(`/users/${result.data.id}`));
    router.push("/users");
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* HP satu kolom; tablet & desktop dua kolom, urutan Tab kiri → kanan → baris berikutnya. */}
      <FieldGroup className="sm:grid sm:grid-cols-2 sm:items-start">
        <TextField name="fullName" label="Nama lengkap" autoComplete="off" required error={fieldError("fullName")} />
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="off"
          description="Password sementara dikirim ke email ini."
          required
          error={fieldError("email")}
        />
        <PhoneInput name="phoneNumber" label="Nomor HP" error={fieldError("phoneNumber")} />
        <RoleField
          roles={roles}
          defaultValue={roles && !roles.includes("USER") ? roles[0] : "USER"}
          error={fieldError("role")}
        />

        <FormActions>
          <ButtonCancel href="/users" />
          <ButtonSave pending={pending} />
        </FormActions>
      </FieldGroup>
    </form>
  );
}

function showCreatedToast(result: CreateUserResult, openDetail: () => void) {
  const action = { label: "Lihat detail", onClick: openDetail };
  if (result.emailSent) {
    notify.success(`Password sementara dikirim ke ${result.email}.`, { title: "Pengguna berhasil dibuat", action });
  } else {
    notify.warning(`Password sementara gagal dikirim ke ${result.email}.`, {
      title: "Pengguna dibuat, tetapi email gagal dikirim",
      timeout: 10000,
      action,
    });
  }
}
