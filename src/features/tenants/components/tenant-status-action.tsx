// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Tombol "Nonaktifkan/Aktifkan" usaha di halaman detail. Berdampak ke SEMUA
// pengguna usaha itu, jadi selalu meminta konfirmasi lewat ActionDialog.

"use client";

import { ActionDialog } from "@/components/action-dialog";
import { TENANT_LABEL } from "@/lib/tenancy";
import { setTenantActive } from "../actions";
import type { TenantListItem } from "../queries";

export function TenantStatusAction({ tenant }: { tenant: TenantListItem }) {
  const noun = TENANT_LABEL.toLowerCase();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">{tenant.isActive ? `Nonaktifkan ${noun}` : `Aktifkan ${noun}`}</p>
        <p className="text-sm text-muted-foreground">
          {tenant.isActive
            ? `Semua pengguna ${noun} ini tidak bisa login. Data & riwayatnya tetap tersimpan.`
            : `Pengguna ${noun} ini bisa login kembali.`}
        </p>
      </div>
      <div className="flex shrink-0 justify-end">
        <ActionDialog
          label={tenant.isActive ? "Nonaktifkan" : "Aktifkan"}
          variant={tenant.isActive ? "destructive" : "outline"}
          title={tenant.isActive ? `Nonaktifkan ${tenant.name}?` : `Aktifkan ${tenant.name}?`}
          description={
            tenant.isActive
              ? "Semua penggunanya langsung tidak bisa memakai aplikasi. Anda bisa mengaktifkannya kembali kapan saja."
              : "Penggunanya bisa login kembali."
          }
          confirmLabel={tenant.isActive ? "Nonaktifkan" : "Aktifkan"}
          successMessage={tenant.isActive ? `${TENANT_LABEL} dinonaktifkan.` : `${TENANT_LABEL} diaktifkan kembali.`}
          onConfirm={() => setTenantActive(tenant.id, !tenant.isActive)}
        />
      </div>
    </div>
  );
}
