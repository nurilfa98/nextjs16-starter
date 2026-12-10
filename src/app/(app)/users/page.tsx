// Halaman /users: daftar pengguna dengan pencarian dan filter Role/Status (pola
// sama dengan semua halaman daftar, components/data-table).
//
// Polanya sama dengan halaman lain: judul statis di luar <Suspense> (langsung
// tampil saat menu diklik), sedangkan bagian yang membaca cookie, searchParams,
// dan database ada di dalamnya.
//
// searchParams adalah Promise. Promise-nya diteruskan ke komponen di dalam
// <Suspense> dan baru di-await di sana, agar kerangka halaman tetap statis.
//
// Referensi:
// - node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md (searchParams)
// - node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md

import type { Metadata } from "next";
import { Suspense } from "react";
import { AddButton } from "@/components/add-button";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { UsersTable } from "@/features/users/components/users-table";
import { listUsers } from "@/features/users/queries";
import { parseUserFilters } from "@/features/users/schemas";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Pengguna",
};

export default function UsersPage({ searchParams }: PageProps<"/users">) {
  return (
    <>
      <PageHeader
        title="Pengguna"
        description="Kelola akun, role, dan status aktif pengguna."
        action={<AddButton href="/users/new" label="Tambah pengguna" />}
      />
      <Suspense fallback={<UsersSkeleton />}>
        <UsersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function UsersContent({ searchParams }: Pick<PageProps<"/users">, "searchParams">) {
  // Mode multi tenant: pengguna selalu milik usaha yang sedang dibuka.
  await requireTenant("user:view"); // [multi-tenant]
  // [single-tenant] await requirePermission("user:view");

  // Filter: ?role=&status= (nilai tidak valid diabaikan).
  const filters = parseUserFilters(await searchParams);
  const users = await listUsers(filters);

  return <UsersTable users={users} filters={filters} />;
}

function UsersSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-full max-w-sm" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
