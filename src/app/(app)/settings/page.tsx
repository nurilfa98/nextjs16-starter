// [multi-tenant] Seluruh folder app/(app)/settings khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Halaman /settings (admin platform, permission settings:manage): pengaturan
// platform. Berlaku untuk semua usaha:
// - Harga paket: harga per bulan + diskon 6 bulan & 1 tahun (dihitung otomatis).
// - Masa gratis + WhatsApp admin platform.
// - Rekening pembayaran.
// - QRIS statis.
// Harga khusus per usaha (hasil negosiasi) diatur di detail usaha.
// Berpindah dengan Usaha & Tagihan lewat tab platform (components/layout/platform-nav.tsx).

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BankAccountsManager } from "@/features/settings/components/bank-accounts-manager";
import { PlatformSettingsForm } from "@/features/settings/components/platform-settings-form";
import { QrisImageForm } from "@/features/settings/components/qris-image-form";
import { listBankAccounts } from "@/features/settings/queries";
import { PlanPricesForm } from "@/features/subscriptions/components/plan-prices-form";
import { listPlans } from "@/features/subscriptions/queries";
import { requirePermission } from "@/lib/auth/dal";
import { getPlatformSettings } from "@/lib/platform-settings";
import { TENANT_LABEL } from "@/lib/tenancy";

export const metadata: Metadata = {
  title: "Pengaturan platform",
};

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Pengaturan platform"
        description={`Harga langganan, cara pembayaran, dan kontak admin platform. Berlaku untuk semua ${TENANT_LABEL.toLowerCase()}.`}
      />
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

async function SettingsContent() {
  await requirePermission("settings:manage");
  const [plans, settings, bankAccounts] = await Promise.all([listPlans(), getPlatformSettings(), listBankAccounts()]);
  const noun = TENANT_LABEL.toLowerCase();

  // Harga per bulan = harga paket 1 bulan; diskon tersimpan di platform_settings.
  const pricing = {
    monthlyPrice: plans.find((plan) => plan.months === 1)?.price ?? 0,
    discount6: settings.discount6,
    discount12: settings.discount12,
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Harga paket</CardTitle>
          <CardDescription>
            Harga sama untuk setiap {noun}. Paket 6 bulan & 1 tahun dihitung otomatis dari harga per bulan dikurangi
            diskon. Admin usaha melihat &quot;setara per bulan&quot; dan &quot;hemat %&quot;.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PlanPricesForm pricing={pricing} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Masa gratis</CardTitle>
          <CardDescription>
            Begitu masa gratis atau langganan habis, {noun} langsung terkunci: admin usaha hanya bisa membuka menu
            Langganan, pengguna lain tidak bisa login.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PlatformSettingsForm settings={settings} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rekening pembayaran</CardTitle>
          <CardDescription>Tampil ke admin usaha saat memilih paket. Boleh lebih dari satu.</CardDescription>
        </CardHeader>
        <CardContent>
          <BankAccountsManager accounts={bankAccounts} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>QRIS</CardTitle>
          <CardDescription>Opsional. Admin usaha memindai lalu mengetik nominal sendiri.</CardDescription>
        </CardHeader>
        <CardContent>
          <QrisImageForm imageKey={settings.qrisImageKey} />
        </CardContent>
      </Card>
    </>
  );
}

function SettingsSkeleton() {
  return (
    <>
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-96 w-full" />
      <Skeleton className="h-48 w-full" />
    </>
  );
}
