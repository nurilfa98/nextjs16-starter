// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Tombol "Buka" untuk akun platform: masuk ke sebuah usaha (cookie usaha aktif)
// lalu ke kotak menu, yang kini berisi menu usaha tersebut.
//
// Server Component: <form action> ke Server Action, tanpa JavaScript tambahan.

import { ArrowRightIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { enterTenant } from "../actions";

export function EnterTenantButton({
  tenantId,
  active,
  size,
  variant,
  children,
}: {
  tenantId: string;
  // true = usaha ini sedang dibuka.
  active?: boolean;
  size?: ComponentProps<typeof Button>["size"];
  variant?: ComponentProps<typeof Button>["variant"];
  children?: ReactNode;
}) {
  return (
    <form action={enterTenant}>
      <input type="hidden" name="tenantId" value={tenantId} />
      <Button type="submit" variant={variant ?? (active ? "secondary" : "outline")} size={size}>
        {children ?? (active ? "Dibuka" : "Buka")}
        <ArrowRightIcon />
      </Button>
    </form>
  );
}
