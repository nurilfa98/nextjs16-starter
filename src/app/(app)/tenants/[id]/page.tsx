// [multi-tenant] Seluruh folder app/(app)/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Halaman /tenants/[id]: detail usaha (permission tenant:manage).
// - Usaha aktif: ubah data, langganan (status, catat pembayaran langsung, harga
//   khusus, tagihan terbaru), nonaktifkan/aktifkan, dan tombol Buka. Usaha tidak
//   dihapus lewat aplikasi.
//
// [id] adalah dynamic segment. Dengan cacheComponents, nilai params baru
// diketahui saat request, jadi aksesnya wajib di dalam <Suspense>.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PlanPricesForm } from "@/features/subscriptions/components/plan-prices-form";
import { RecordPaymentForm } from "@/features/subscriptions/components/record-payment-form";
import { TenantAccessBadge } from "@/features/subscriptions/components/subscription-badges";
import { SubscriptionsList } from "@/features/subscriptions/components/subscriptions-list";
import { discountFromPrice } from "@/features/subscriptions/pricing";
import { getTenantSubscriptionState, listPlansForTenant, listSubscriptions } from "@/features/subscriptions/queries";
import { accessLabel } from "@/features/tenants/components/tenant-card";
import { EnterTenantButton } from "@/features/tenants/components/enter-tenant-button";
import { TenantForm } from "@/features/tenants/components/tenant-form";
import { TenantStatusAction } from "@/features/tenants/components/tenant-status-action";
import { TenantStatusBadge } from "@/features/tenants/components/tenant-status-badge";
import { getTenantDetail } from "@/features/tenants/queries";
import { requirePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/dates";
import { TENANT_LABEL } from "@/lib/tenancy";

export const metadata: Metadata = {
  title: `Detail ${TENANT_LABEL}`,
};

export default function TenantDetailPage({ params }: PageProps<"/tenants/[id]">) {
  return (
    <Suspense fallback={<TenantDetailSkeleton />}>
      {params.then(({ id }) => (
        <TenantDetailContent id={id} />
      ))}
    </Suspense>
  );
}

async function TenantDetailContent({ id }: { id: string }) {
  const actor = await requirePermission("tenant:manage");
  const tenant = await getTenantDetail(id);
  if (!tenant) notFound();

  const noun = TENANT_LABEL.toLowerCase();
  const canManagePrices = can(actor, "settings:manage");
  const [state, plans, recent] = await Promise.all([
    getTenantSubscriptionState(tenant.id),
    listPlansForTenant(tenant.id),
    listSubscriptions({ tenantId: tenant.id, limit: 5 }),
  ]);

  // Isian awal harga khusus: harga per bulan + diskon, diturunkan dari harga yang
  // berlaku sekarang (khusus bila ada, selain itu standar).
  const monthly = plans.find((plan) => plan.months === 1)?.price ?? 0;
  const pricing = {
    monthlyPrice: monthly,
    discount6: discountFromPrice(monthly, plans.find((plan) => plan.months === 6)?.price ?? 0, 6),
    discount12: discountFromPrice(monthly, plans.find((plan) => plan.months === 12)?.price ?? 0, 12),
  };
  const customNote = plans.find((plan) => plan.custom && plan.note)?.note ?? null;

  return (
    <>
      <PageHeader
        title={tenant.name}
        description={`${tenant.userCount} pengguna · dibuat ${formatDateTime(tenant.createdAt)}`}
        badge={<TenantStatusBadge isActive={tenant.isActive} />}
        action={<EnterTenantButton tenantId={tenant.id} active={tenant.id === actor.activeTenant?.id} />}
      />
      <Card>
        <CardHeader>
          <CardTitle>Data {noun}</CardTitle>
          <CardDescription>Nama, jenis usaha, alamat, dan nomor HP.</CardDescription>
        </CardHeader>
        <CardContent>
          <FreshOnVisit>
            <TenantForm tenant={tenant} />
          </FreshOnVisit>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Langganan</CardTitle>
            <TenantAccessBadge status={tenant.access.status} />
          </div>
          <CardDescription>{accessLabel(tenant.access)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {state?.open && (
            <p className="rounded-lg border border-sky-300 bg-sky-50 p-3 text-sm dark:border-sky-800 dark:bg-sky-950/40">
              Ada tagihan yang belum selesai (
              {state.open.status === "UNDERPAID" ? "kurang bayar" : "menunggu konfirmasi"}).{" "}
              <Link href={`/billing?tenantId=${tenant.id}`} className="font-medium underline">
                Buka di Tagihan
              </Link>
            </p>
          )}
          <RecordPaymentForm
            tenantId={tenant.id}
            tenantName={tenant.name}
            plans={plans}
            hasOpenInvoice={!!state?.open}
          />
          {canManagePrices && (
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-sm font-medium">Harga khusus</p>
                <p className="text-sm text-muted-foreground">
                  Hasil negosiasi; menggantikan harga standar untuk {noun} ini. Periode yang hasilnya sama dengan harga
                  standar tidak disimpan sebagai harga khusus.
                </p>
              </div>
              <PlanPricesForm
                pricing={pricing}
                tenantId={tenant.id}
                note={customNote}
                standard={plans.map((plan) => ({ months: plan.months, price: plan.standardPrice }))}
              />
            </div>
          )}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Tagihan terbaru</p>
              <Button
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={<Link href={`/billing?tenantId=${tenant.id}`} />}
              >
                Lihat semua
              </Button>
            </div>
            <SubscriptionsList subscriptions={recent} platform />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status</CardTitle>
          <CardDescription>Menentukan apakah pengguna {noun} ini bisa login.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <TenantStatusAction tenant={tenant} />
        </CardContent>
      </Card>
    </>
  );
}

function TenantDetailSkeleton() {
  return (
    <>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-96 w-full" />
    </>
  );
}
