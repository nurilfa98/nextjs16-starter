// Halaman /example-sales/new: tambah penjualan (permission example-sale:manage).

import type { Metadata } from "next";
import { Suspense } from "react";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ExampleSaleForm } from "@/features/example-sales/components/example-sale-form";
import { listSaleItemOptions } from "@/features/example-sales/queries";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";
import { zonedDateString } from "@/lib/dates";

export const metadata: Metadata = {
  title: "Tambah Example Penjualan",
};

export default function NewExampleSalePage() {
  return (
    <>
      <PageHeader title="Tambah example penjualan" description="Acuan transaksi & baris barang" />
      <Card>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <NewExampleSaleContent />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function NewExampleSaleContent() {
  const actor = await requireTenant("example-sale:manage"); // [multi-tenant]
  // [single-tenant] await requirePermission("example-sale:manage");
  const itemOptions = await listSaleItemOptions(actor.tenantId); // [multi-tenant]
  // [single-tenant] const itemOptions = await listSaleItemOptions();
  return (
    <FreshOnVisit>
      <ExampleSaleForm itemOptions={itemOptions} today={zonedDateString(new Date())} />
    </FreshOnVisit>
  );
}
