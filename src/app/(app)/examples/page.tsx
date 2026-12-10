// Halaman /examples: daftar example dengan pencarian dan filter.
// Judul statis di luar <Suspense> (langsung tampil saat menu diklik); bagian yang membaca
// cookie, searchParams, dan database ada di dalamnya. Pola sama dengan app/(app)/users/page.tsx.

import type { Metadata } from "next";
import { Suspense } from "react";
import { AddButton } from "@/components/add-button";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ExamplesTable } from "@/features/examples/components/examples-table";
import { listExamples } from "@/features/examples/queries";
import { parseExampleFilters } from "@/features/examples/schemas";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";

export const metadata: Metadata = {
  title: "Example",
};

export default function ExamplesPage({ searchParams }: PageProps<"/examples">) {
  return (
    <>
      <PageHeader
        title="Example"
        description="Acuan pola CRUD modul baru"
        action={
          <Suspense fallback={null}>
            <AddAction />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <ExamplesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// Tombol Tambah hanya untuk yang boleh mengelola.
async function AddAction() {
  const actor = await requireTenant("example:view"); // [multi-tenant]
  // [single-tenant] const actor = await requirePermission("example:view");
  if (!can(actor, "example:manage")) return null;
  return <AddButton href="/examples/new" />;
}

async function ExamplesContent({ searchParams }: Pick<PageProps<"/examples">, "searchParams">) {
  const actor = await requireTenant("example:view"); // [multi-tenant]
  // [single-tenant] await requirePermission("example:view");
  const filters = parseExampleFilters(await searchParams);
  const rows = await listExamples(actor.tenantId, filters); // [multi-tenant]
  // [single-tenant] const rows = await listExamples(filters);
  return <ExamplesTable rows={rows} filters={filters} />;
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-full max-w-sm" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
