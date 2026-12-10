// [multi-tenant] Seluruh folder app/(app)/billing khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Halaman /billing (admin platform, permission subscription:manage): semua tagihan
// langganan lintas usaha. Tagihan yang menunggu konfirmasi (klaim bayar) tampil
// paling atas: lihat bukti, terima dengan nominal yang masuk, atau tolak dengan
// alasan. Filter ?status=&tenantId= (tenantId dari tautan di detail usaha).

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusFilter } from "@/features/subscriptions/components/status-filter";
import { SubscriptionsList } from "@/features/subscriptions/components/subscriptions-list";
import { listSubscriptions } from "@/features/subscriptions/queries";
import { parseSubscriptionFilters } from "@/features/subscriptions/schemas";
import { requirePermission } from "@/lib/auth/dal";
import { TENANT_LABEL } from "@/lib/tenancy";

export const metadata: Metadata = {
  title: "Tagihan",
};

export default function BillingPage({ searchParams }: PageProps<"/billing">) {
  return (
    <>
      <PageHeader
        title="Tagihan langganan"
        description={`Tagihan semua ${TENANT_LABEL.toLowerCase()}. Setelah admin usaha mengirim bukti bayar, cocokkan mutasi rekening lalu terima agar langganan diperpanjang.`}
      />
      <Suspense fallback={<BillingSkeleton />}>
        <BillingContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function BillingContent({ searchParams }: Pick<PageProps<"/billing">, "searchParams">) {
  await requirePermission("subscription:manage");
  const filters = parseSubscriptionFilters(await searchParams, { allowTenant: true });
  const subscriptions = await listSubscriptions(filters);

  return (
    <div className="flex flex-col gap-4">
      <StatusFilter basePath="/billing" status={filters.status} keep={{ tenantId: filters.tenantId }} />
      <SubscriptionsList
        subscriptions={subscriptions}
        platform
        emptyMessage={filters.status ? "Tidak ada tagihan pada filter ini." : "Belum ada tagihan."}
      />
    </div>
  );
}

function BillingSkeleton() {
  return (
    <>
      <Skeleton className="h-9 w-full max-w-xs" />
      <Skeleton className="h-64 w-full" />
    </>
  );
}
