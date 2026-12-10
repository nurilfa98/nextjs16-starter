// [multi-tenant] Seluruh folder app/(app)/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Halaman /tenants: halaman pertama akun platform setelah login. Kartu usaha
// besar dengan pencarian; klik kartu = detail usaha, tombol "Buka" = masuk ke
// usaha (kotak menu usaha itu). Pengguna usaha tidak punya akses ke sini
// (requirePermission mengembalikan mereka ke /).
//
// Judul statis di luar <Suspense>; pengecekan akses dan data ada di dalamnya.

import type { Metadata } from "next";
import { Suspense } from "react";
import { AddButton } from "@/components/add-button";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TenantCard } from "@/features/tenants/components/tenant-card";
import { TenantSearchList } from "@/features/tenants/components/tenant-search-list";
import { listTenants } from "@/features/tenants/queries";
import { requirePermission } from "@/lib/auth/dal";
import { TENANT_LABEL } from "@/lib/tenancy";

export const metadata: Metadata = {
  title: TENANT_LABEL,
};

export default function TenantsPage() {
  return (
    <>
      <PageHeader
        title={TENANT_LABEL}
        description={`Klien aplikasi ini. Klik kartu untuk detail, atau Buka untuk mengelola menu ${TENANT_LABEL.toLowerCase()}nya.`}
        action={<AddButton href="/tenants/new" label={`Tambah ${TENANT_LABEL.toLowerCase()}`} />}
      />
      <Suspense fallback={<TenantsSkeleton />}>
        <TenantsContent />
      </Suspense>
    </>
  );
}

async function TenantsContent() {
  const user = await requirePermission("tenant:manage");
  const tenants = await listTenants();
  const noun = TENANT_LABEL.toLowerCase();

  if (tenants.length === 0) {
    return (
      <div className="flex flex-col gap-1 rounded-lg border border-dashed p-6 text-sm">
        <p className="font-medium">Belum ada {noun}.</p>
        <p className="text-muted-foreground">
          Klik &quot;Tambah {noun}&quot;, lalu buka {noun}nya dan tambahkan akun admin di menu Pengguna.
        </p>
      </div>
    );
  }
  return (
    <TenantSearchList
      entries={tenants.map((tenant) => ({
        key: tenant.id,
        searchText: `${tenant.name} ${tenant.businessType ?? ""} ${tenant.adminNames.join(" ")}`,
        card: <TenantCard tenant={tenant} opened={tenant.id === user.activeTenant?.id} />,
      }))}
    />
  );
}

function TenantsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Skeleton className="h-44" />
      <Skeleton className="h-44" />
      <Skeleton className="h-44" />
    </div>
  );
}
