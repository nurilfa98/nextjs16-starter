// [multi-tenant] Seluruh folder app/(app)/subscription khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Halaman /subscription: langganan SATU usaha (admin usaha). docs/MULTI-TENANT.md bagian 7.
// - Kartu status: masa gratis / aktif / habis, sampai tanggal.
// - Tagihan terbuka (menunggu konfirmasi / kurang bayar): nominal, riwayat pembayaran,
//   form bukti kekurangan, hubungi admin.
// - Selain itu: pilihan paket → panel pembayaran → "Saya sudah bayar" (memilih paket
//   tidak menyimpan apa pun). Penolakan terakhir tampil sebagai pemberitahuan.
// - Riwayat tagihan (filter ?status=).
//
// Ini satu-satunya halaman bisnis yang boleh dibuka admin usaha saat langganan habis
// (lib/auth/tenant-context.ts → isPathAllowedWhenLocked). Akun platform tidak punya
// halaman ini: langganan usaha dikelola dari detail usaha dan menu Tagihan.

import { LockIcon, XCircleIcon } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MENU_ITEMS } from "@/components/layout/nav-config";
import { PageHeader } from "@/components/layout/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { listBankAccounts } from "@/features/settings/queries";
import { InvoiceCard } from "@/features/subscriptions/components/invoice-card";
import { PlanCards } from "@/features/subscriptions/components/plan-cards";
import { StatusFilter } from "@/features/subscriptions/components/status-filter";
import { TenantAccessBadge } from "@/features/subscriptions/components/subscription-badges";
import { SubscriptionsList } from "@/features/subscriptions/components/subscriptions-list";
import { TENANT_ACCESS_LABELS } from "@/features/subscriptions/constants";
import {
  getTenantSubscriptionState,
  listPayments,
  listPlansForTenant,
  listSubscriptions,
} from "@/features/subscriptions/queries";
import { parseSubscriptionFilters } from "@/features/subscriptions/schemas";
import { requireTenant } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { isSuperadmin } from "@/lib/auth/roles";
import { formatDate } from "@/lib/dates";
import { firstParam } from "@/lib/filters";
import { getPlatformSettings } from "@/lib/platform-settings";

export const metadata: Metadata = {
  title: "Langganan",
};

export default function SubscriptionPage({ searchParams }: PageProps<"/subscription">) {
  return (
    <>
      <PageHeader title="Langganan" description="Status langganan, pilihan paket, dan riwayat tagihan." />
      <Suspense fallback={<SubscriptionSkeleton />}>
        <SubscriptionContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SubscriptionContent({ searchParams }: Pick<PageProps<"/subscription">, "searchParams">) {
  const actor = await requireTenant("subscription:view");
  // Akun platform mengelola langganan dari detail usaha (bukan membayar atas namanya sendiri).
  if (isSuperadmin(actor.role)) redirect(`/tenants/${actor.tenantId}`);

  const params = await searchParams;
  const filters = parseSubscriptionFilters(params, { allowTenant: false });
  // ?from=/users: user mengklik menu lain saat langganan habis (menu-launcher.tsx).
  const fromMenu = MENU_ITEMS.find((item) => item.href === firstParam(params.from));

  const [state, plans, settings, banks, history] = await Promise.all([
    getTenantSubscriptionState(actor.tenantId),
    listPlansForTenant(actor.tenantId),
    getPlatformSettings(),
    listBankAccounts(),
    listSubscriptions({ ...filters, tenantId: actor.tenantId }),
  ]);
  if (!state) return null;
  const { access, open, lastRejected } = state;
  const payments = open ? await listPayments(open.id) : [];
  const payment = { banks, hasQris: settings.qrisImageKey != null, adminPhone: settings.adminPhone };
  const canChoose = can(actor, "subscription:view");

  return (
    <div className="flex flex-col gap-6">
      {access.locked && fromMenu && (
        <Alert variant="destructive">
          <LockIcon />
          <AlertTitle>Menu {fromMenu.title} belum bisa dibuka</AlertTitle>
          <AlertDescription>
            Masa langganan sudah berakhir. Pilih paket di bawah dan lakukan pembayaran; setelah admin platform
            mengonfirmasi lunas, semua menu terbuka kembali dan masa aktif dihitung dari tanggal lunas.
          </AlertDescription>
        </Alert>
      )}
      <Card className={access.locked ? "border-rose-300 dark:border-rose-700" : undefined}>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{actor.activeTenant.name}</CardTitle>
            <TenantAccessBadge status={access.status} />
          </div>
          <CardDescription>{TENANT_ACCESS_LABELS[access.status]}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          <span className="font-mono text-2xl font-semibold tabular-nums">
            {access.locked ? `Habis sejak ${formatDate(access.until)}` : `s.d. ${formatDate(access.until)}`}
          </span>
          <p className="text-sm text-muted-foreground">
            {access.locked
              ? "Aplikasi tidak bisa dipakai sampai langganan diperpanjang. Pilih paket di bawah."
              : access.daysLeft <= 7
                ? `${Math.max(access.daysLeft, 0)} hari lagi. Perpanjang sekarang agar tidak terputus.`
                : "Perpanjangan dihitung dari tanggal berakhir, jadi membayar lebih awal tidak merugikan."}
          </p>
        </CardContent>
      </Card>

      {open ? (
        <InvoiceCard invoice={open} payments={payments} payment={payment} tenantName={actor.activeTenant.name} />
      ) : (
        <section className="flex flex-col gap-3">
          {lastRejected && (
            <Alert variant="destructive">
              <XCircleIcon />
              <AlertTitle>
                Klaim pembayaran {lastRejected.rejectedAtLabel ? `pada ${lastRejected.rejectedAtLabel} ` : ""}ditolak
              </AlertTitle>
              <AlertDescription>
                Alasan admin: {lastRejected.rejectionNote}. Periksa kembali transfer Anda, lalu pilih paket dan kirim
                bukti yang benar.
              </AlertDescription>
            </Alert>
          )}
          <h2 className="text-sm font-medium text-muted-foreground">Pilih paket</h2>
          <PlanCards
            plans={plans}
            isRenewal={access.status !== "TRIAL"}
            canChoose={canChoose}
            payment={payment}
            tenantName={actor.activeTenant.name}
          />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-muted-foreground">Riwayat tagihan</h2>
        <StatusFilter basePath="/subscription" status={filters.status} />
        <SubscriptionsList subscriptions={history} />
      </section>
    </div>
  );
}

function SubscriptionSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-36" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
      <Skeleton className="h-48" />
    </div>
  );
}
