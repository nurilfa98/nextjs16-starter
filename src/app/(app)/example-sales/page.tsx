// Halaman /example-sales: daftar penjualan per bulan. Pola sama dengan app/(app)/examples/page.tsx.

import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { AddButton } from "@/components/add-button";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ExampleSalesTable } from "@/features/example-sales/components/example-sales-table";
import { listExampleSales } from "@/features/example-sales/queries";
import { parseExampleSaleFilters } from "@/features/example-sales/schemas";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { zonedDateString } from "@/lib/dates";

export const metadata: Metadata = {
  title: "Example Penjualan",
};

export default function ExampleSalesPage({ searchParams }: PageProps<"/example-sales">) {
  return (
    <>
      <PageHeader
        title="Example Penjualan"
        description="Acuan transaksi & baris barang"
        action={
          <Suspense fallback={null}>
            <AddAction />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <ExampleSalesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// Tombol Tambah hanya untuk yang boleh mengelola.
async function AddAction() {
  const actor = await requireTenant("example-sale:view"); // [multi-tenant]
  // [single-tenant] const actor = await requirePermission("example-sale:view");
  if (!can(actor, "example-sale:manage")) return null;
  return <AddButton href="/example-sales/new" />;
}

async function ExampleSalesContent({ searchParams }: Pick<PageProps<"/example-sales">, "searchParams">) {
  const actor = await requireTenant("example-sale:view"); // [multi-tenant]
  // [single-tenant] await requirePermission("example-sale:view");
  await io(); // sebelum membaca jam; penjelasan di features/users/queries.ts
  const currentMonth = zonedDateString(new Date()).slice(0, 7);
  const filters = parseExampleSaleFilters(await searchParams, currentMonth);
  const rows = await listExampleSales(actor.tenantId, filters); // [multi-tenant]
  // [single-tenant] const rows = await listExampleSales(filters);
  return <ExampleSalesTable rows={rows} filters={filters} currentMonth={currentMonth} />;
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-full max-w-sm" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
