// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Badge status usaha: Aktif = hijau, Nonaktif = abu-abu (aturan warna
// components/tone-badge.tsx).

import { ToneBadge } from "@/components/tone-badge";

export function TenantStatusBadge({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <ToneBadge tone="success">Aktif</ToneBadge>
  ) : (
    <ToneBadge tone="pending" className="text-slate-900 dark:text-slate-100">
      Nonaktif
    </ToneBadge>
  );
}
