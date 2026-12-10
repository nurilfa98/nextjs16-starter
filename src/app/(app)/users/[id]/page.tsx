// Halaman /users/[id]: detail, ubah, reset password, dan aktif/nonaktif pengguna
// (pengguna tidak dihapus). Tanpa permission user:manage, atau untuk akun sendiri:
// tampilan baca saja (akun sendiri diubah lewat menu Profil).
//
// [id] adalah dynamic segment. Dengan cacheComponents, nilai params baru
// diketahui saat request, jadi aksesnya wajib di dalam <Suspense>.
//
// Referensi:
// - node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/dynamic-routes.md
//   (bagian "With Cache Components" → "Without generateStaticParams")
// - node_modules/next/dist/docs/01-app/03-api-reference/04-functions/not-found.md

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DetailItem, DetailList } from "@/components/detail-list";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAccountActions } from "@/features/users/components/user-account-actions";
import { RoleBadge, StatusBadge } from "@/features/users/components/user-badges";
import { UserEditForm } from "@/features/users/components/user-edit-form";
import { getUserDetail } from "@/features/users/queries";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = {
  title: "Detail Pengguna",
};

export default function UserDetailPage({ params }: PageProps<"/users/[id]">) {
  return (
    <Suspense fallback={<UserDetailSkeleton />}>
      {params.then(({ id }) => (
        <UserDetailContent id={id} />
      ))}
    </Suspense>
  );
}

async function UserDetailContent({ id }: { id: string }) {
  const actor = await requireTenant("user:view"); // [multi-tenant]
  // [single-tenant] const actor = await requirePermission("user:view");
  const canManage = can(actor, "user:manage");

  const user = await getUserDetail(id);
  if (!user) notFound();

  const header = <PageHeader title={user.fullName} description={user.email} badge={<StatusBadge user={user} />} />;

  if (!canManage || user.id === actor.id) {
    return (
      <>
        {header}
        <Card>
          <CardHeader>
            <CardTitle>Data pengguna</CardTitle>
            <CardDescription>
              {user.id === actor.id
                ? "Ubah data Anda sendiri lewat menu Profil."
                : "Anda hanya memiliki akses untuk melihat data pengguna."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DetailList>
              <DetailItem label="Nomor HP">{user.phoneNumber ? formatPhone(user.phoneNumber) : "-"}</DetailItem>
              <DetailItem label="Role">
                <RoleBadge role={user.role} />
              </DetailItem>
              <DetailItem label="Dibuat">{formatDateTime(user.createdAt)}</DetailItem>
            </DetailList>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      <Card>
        <CardHeader>
          <CardTitle>Data pengguna</CardTitle>
          <CardDescription>Nama, email, nomor HP, dan role.</CardDescription>
        </CardHeader>
        <CardContent>
          <FreshOnVisit>
            <UserEditForm user={user} />
          </FreshOnVisit>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Akun</CardTitle>
          <CardDescription>Password dan status akses akun.</CardDescription>
        </CardHeader>
        <CardContent>
          <UserAccountActions user={user} />
        </CardContent>
      </Card>
    </>
  );
}

function UserDetailSkeleton() {
  return (
    <>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-96 w-full" />
    </>
  );
}
