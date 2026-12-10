// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Nama usaha di navbar untuk pengguna usaha (ADMIN, USER), supaya jelas data
// usaha mana yang sedang dipakai. Akun platform tidak melihat ini: usaha yang
// mereka buka ditandai pita di bawah header (active-tenant-bar.tsx).

import { Building2Icon } from "lucide-react";
import type { CurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";

export function ActiveTenantIndicator({ user }: { user: CurrentUser }) {
  if (!user.activeTenant || can(user, "tenant:manage")) return null;

  return (
    // Lebar dibatasi agar nama panjang terpotong dan tidak mendorong tombol lain di HP.
    <div className="flex max-w-28 min-w-0 items-center gap-1.5 text-sm sm:max-w-48">
      <Building2Icon className="size-4 shrink-0 text-brand" />
      <span className="truncate font-medium" title={user.activeTenant.name}>
        {user.activeTenant.name}
      </span>
    </div>
  );
}
