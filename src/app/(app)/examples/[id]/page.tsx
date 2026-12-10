// Halaman /examples/[id]: detail, ubah, nonaktifkan/aktifkan, dan hapus permanen example.
// Tanpa permission example:manage: tampilan baca saja. Kartu Riwayat (RecordHistory)
// menampilkan pembuat dan pengubah terakhir; pengguna nonaktif diberi tanda.
// [id] adalah dynamic segment: dengan cacheComponents aksesnya wajib di dalam <Suspense>.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionCard } from "@/components/action-card";
import { DetailItem, DetailList } from "@/components/detail-list";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { ToneBadge } from "@/components/tone-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RecordHistory } from "@/components/record-history";
import { Skeleton } from "@/components/ui/skeleton";
import { ExampleActiveAction, ExampleDeleteAction } from "@/features/examples/components/example-actions";
import { ExampleForm } from "@/features/examples/components/example-form";
import { EXAMPLE_CATEGORY_LABELS, EXAMPLE_STATUS_LABELS, EXAMPLE_STATUS_TONES } from "@/features/examples/constants";
import { getExample } from "@/features/examples/queries";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatDateOnly, formatNumber, formatRupiah } from "@/lib/format";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = {
  title: "Detail Example",
};

export default function ExampleDetailPage({ params }: PageProps<"/examples/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      {params.then(({ id }) => (
        <ExampleDetailContent id={id} />
      ))}
    </Suspense>
  );
}

async function ExampleDetailContent({ id }: { id: string }) {
  const actor = await requireTenant("example:view"); // [multi-tenant]
  // [single-tenant] const actor = await requirePermission("example:view");
  const canManage = can(actor, "example:manage");

  const example = await getExample(actor.tenantId, id); // [multi-tenant]
  // [single-tenant] const example = await getExample(id);
  if (!example) notFound();

  const header = (
    <PageHeader
      title={example.name}
      description={example.number}
      badge={example.isActive ? undefined : <ToneBadge tone="pending">Nonaktif</ToneBadge>}
    />
  );

  if (!canManage) {
    return (
      <>
        {header}
        <Card>
          <CardContent>
            <DetailList>
              <DetailItem label="Nomor">{example.number}</DetailItem>
              <DetailItem label="Nama">{example.name}</DetailItem>
              <DetailItem label="Kategori">{EXAMPLE_CATEGORY_LABELS[example.category]}</DetailItem>
              <DetailItem label="Status">
                <ToneBadge tone={EXAMPLE_STATUS_TONES[example.status]}>
                  {EXAMPLE_STATUS_LABELS[example.status]}
                </ToneBadge>
              </DetailItem>
              <DetailItem label="Nominal">{formatRupiah(example.amount)}</DetailItem>
              <DetailItem label="Jumlah">{example.quantity === null ? "-" : formatNumber(example.quantity)}</DetailItem>
              <DetailItem label="Jatuh tempo">{example.dueDate ? formatDateOnly(example.dueDate) : "-"}</DetailItem>
              <DetailItem label="No. HP kontak">
                {example.contactPhone ? formatPhone(example.contactPhone) : "-"}
              </DetailItem>
              <DetailItem label="Prioritas">{example.isPriority ? "Ya" : "Tidak"}</DetailItem>
              <DetailItem label="Catatan" wide>
                {example.notes ?? "-"}
              </DetailItem>
            </DetailList>
          </CardContent>
        </Card>
        <RecordHistory record={example} />
      </>
    );
  }

  return (
    <>
      {header}
      <Card>
        <CardHeader>
          <CardTitle>Data example</CardTitle>
        </CardHeader>
        <CardContent>
          <FreshOnVisit>
            <ExampleForm example={example} />
          </FreshOnVisit>
        </CardContent>
      </Card>
      <RecordHistory record={example} />
      <ActionCard
        title="Status"
        description="Data nonaktif tidak muncul di pilihan saat membuat data baru; riwayat tetap utuh."
      >
        <ExampleActiveAction example={example} />
      </ActionCard>
      <ActionCard
        title="Hapus"
        description="Hapus permanen, hanya bila data tidak dipakai di data lain (bila sudah dipakai, nonaktifkan saja)."
      >
        <ExampleDeleteAction example={example} />
      </ActionCard>
    </>
  );
}

function DetailSkeleton() {
  return (
    <>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-96 w-full" />
    </>
  );
}
