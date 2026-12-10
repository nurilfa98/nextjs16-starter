// Pilihan role di form tambah & ubah pengguna (dropdown OptionSelect global).

import { OptionSelect } from "@/components/option-select";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { ASSIGNABLE_ROLES, ROLE_LABELS, type Role } from "@/lib/auth/roles";

// Superadmin tidak ditawarkan di form (akunnya dibuat lewat terminal).
// `roles` = pilihan role yang boleh diberikan (bawaan: ASSIGNABLE_ROLES).
export function RoleField({
  defaultValue,
  error,
  roles = ASSIGNABLE_ROLES,
}: {
  defaultValue?: Role;
  error?: string;
  roles?: readonly Role[];
}) {
  const options = roles.map((role) => ({ value: role, label: ROLE_LABELS[role] }));
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor="role">Role</FieldLabel>
      <OptionSelect
        id="role"
        name="role"
        options={options}
        defaultValue={defaultValue}
        placeholder="Pilih role"
        required
        aria-invalid={!!error}
      />
      <FieldError>{error}</FieldError>
    </Field>
  );
}
