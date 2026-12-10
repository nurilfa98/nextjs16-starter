// Halaman /users/new: tambah pengguna baru (permission user:manage).

import type { Metadata } from "next";
import { Suspense } from "react";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserCreateForm } from "@/features/users/components/user-create-form";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Tambah Pengguna",
};

export default function NewUserPage() {
  return (
    <>
      <PageHeader
        title="Tambah pengguna"
        description="Password sementara dikirim ke email pengguna, lalu pengguna diminta menggantinya saat pertama login."
      />
      <Card>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <NewUserContent />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function NewUserContent() {
  await requireTenant("user:manage"); // [multi-tenant]
  // [single-tenant] await requirePermission("user:manage");
  return (
    <FreshOnVisit>
      <UserCreateForm />
    </FreshOnVisit>
  );
}
