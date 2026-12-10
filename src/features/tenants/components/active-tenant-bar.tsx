// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Pita di bawah header untuk akun platform yang sedang membuka sebuah usaha:
// mengingatkan data usaha mana yang sedang dikelola, dengan tombol "Ganti" (ke
// daftar usaha) dan "Keluar" (lepas usaha aktif). Pengguna usaha tidak melihat
// pita ini (nama usahanya ada di header, active-tenant-indicator.tsx).
//
// Server Component: tombol memakai <form action> ke Server Action.

import { Building2Icon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { TENANT_LABEL } from "@/lib/tenancy";
import { leaveTenant } from "../actions";

export function ActiveTenantBar({ user }: { user: CurrentUser }) {
  if (!user.activeTenant || !can(user, "tenant:manage")) return null;
  const tenant = user.activeTenant;

  return (
    <div className="border-b bg-brand/5">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-1.5 text-sm">
        <Building2Icon className="size-4 shrink-0 text-brand" />
        <span className="min-w-0 truncate">
          <span className="text-muted-foreground">Melihat {TENANT_LABEL.toLowerCase()} </span>
          <span className="font-medium">{tenant.name}</span>
          {!tenant.isActive && <span className="text-muted-foreground"> (nonaktif)</span>}
        </span>
        <div className="ml-auto flex shrink-0 items-center">
          <Button variant="ghost" size="sm" className="h-7 px-2" nativeButton={false} render={<Link href="/tenants" />}>
            Ganti
          </Button>
          <form action={leaveTenant}>
            <Button type="submit" variant="ghost" size="sm" className="h-7 px-2 text-muted-foreground">
              Keluar
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
