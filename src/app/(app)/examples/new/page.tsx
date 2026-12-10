// Halaman /examples/new: tambah example (permission example:manage).

import type { Metadata } from "next";
import { Suspense } from "react";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ExampleForm } from "@/features/examples/components/example-form";

import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Tambah Example",
};

export default function NewExamplePage() {
  return (
    <>
      <PageHeader title="Tambah example" description="Acuan pola CRUD modul baru" />
      <Card>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <NewExampleContent />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function NewExampleContent() {
  await requireTenant("example:manage"); // [multi-tenant]
  // [single-tenant] await requirePermission("example:manage");
  return (
    <FreshOnVisit>
      <ExampleForm />
    </FreshOnVisit>
  );
}
