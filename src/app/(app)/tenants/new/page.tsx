// [multi-tenant] Seluruh folder app/(app)/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Halaman /tenants/new: tambah usaha baru (permission tenant:manage).

import type { Metadata } from "next";
import { Suspense } from "react";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TenantForm } from "@/features/tenants/components/tenant-form";
import { requirePermission } from "@/lib/auth/dal";
import { TENANT_LABEL } from "@/lib/tenancy";

export const metadata: Metadata = {
  title: `Tambah ${TENANT_LABEL}`,
};

export default function NewTenantPage() {
  return (
    <>
      <PageHeader
        title={`Tambah ${TENANT_LABEL.toLowerCase()}`}
        description={`Setelah ${TENANT_LABEL.toLowerCase()} dibuat, buka ${TENANT_LABEL.toLowerCase()}nya lalu tambahkan akun admin di menu Pengguna.`}
      />
      <Card>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <NewTenantContent />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function NewTenantContent() {
  await requirePermission("tenant:manage");
  return (
    <FreshOnVisit>
      <TenantForm />
    </FreshOnVisit>
  );
}
