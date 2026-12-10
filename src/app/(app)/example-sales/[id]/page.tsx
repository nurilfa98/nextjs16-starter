// Halaman /example-sales/[id]. Tampilannya mengikuti status:
//   DRAFT + boleh mengelola → form ubah, Finalkan, dan Hapus draf
//   lainnya                 → baca saja; FINAL bisa dibatalkan (permission example-sale:cancel)

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionCard } from "@/components/action-card";
import { DetailItem, DetailList } from "@/components/detail-list";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { ActorTime, RecordHistory } from "@/components/record-history";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ExampleSaleCancelAction,
  ExampleSaleDeleteAction,
} from "@/features/example-sales/components/example-sale-actions";
import { ExampleSaleForm } from "@/features/example-sales/components/example-sale-form";
import { ExampleSaleStatusBadge } from "@/features/example-sales/components/example-sale-status-badge";
import { getExampleSale, listSaleItemOptions, type ExampleSaleDetail } from "@/features/example-sales/queries";
import { lineSubtotal } from "@/features/example-sales/service";
import { requireTenant } from "@/lib/auth/dal"; // [multi-tenant]
// [single-tenant] import { requirePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { zonedDateString } from "@/lib/dates";
import { formatDateOnly, formatNumber, formatRupiah } from "@/lib/format";

export const metadata: Metadata = {
  title: "Detail Example Penjualan",
};

export default function ExampleSaleDetailPage({ params }: PageProps<"/example-sales/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      {params.then(({ id }) => (
        <ExampleSaleDetailContent id={id} />
      ))}
    </Suspense>
  );
}

async function ExampleSaleDetailContent({ id }: { id: string }) {
  const actor = await requireTenant("example-sale:view"); // [multi-tenant]
  // [single-tenant] const actor = await requirePermission("example-sale:view");
  const sale = await getExampleSale(actor.tenantId, id); // [multi-tenant]
  // [single-tenant] const sale = await getExampleSale(id);
  if (!sale) notFound();

  const header = (
    <PageHeader
      title={sale.number ?? "Draf penjualan"}
      description={sale.customerName}
      badge={<ExampleSaleStatusBadge status={sale.status} />}
    />
  );

  if (sale.status === "DRAFT" && can(actor, "example-sale:manage")) {
    const currentIds = sale.items.map((item) => item.exampleId);
    const itemOptions = await listSaleItemOptions(actor.tenantId, currentIds); // [multi-tenant]
    // [single-tenant] const itemOptions = await listSaleItemOptions(currentIds);
    return (
      <>
        {header}
        <Card>
          <CardContent>
            <FreshOnVisit>
              <ExampleSaleForm sale={sale} itemOptions={itemOptions} today={zonedDateString(new Date())} />
            </FreshOnVisit>
          </CardContent>
        </Card>
        <RecordHistory record={sale} />
        <ActionCard title="Hapus" description="Hanya draf yang bisa dihapus. Penjualan final dibatalkan.">
          <ExampleSaleDeleteAction id={sale.id} />
        </ActionCard>
      </>
    );
  }

  return (
    <>
      {header}
      <Card>
        <CardContent className="flex flex-col gap-6">
          <DetailList>
            <DetailItem label="Tanggal">{formatDateOnly(sale.saleDate)}</DetailItem>
            <DetailItem label="Pelanggan">{sale.customerName}</DetailItem>
            <DetailItem label="Catatan" wide>
              {sale.notes ?? "-"}
            </DetailItem>
            {sale.cancelReason && (
              <DetailItem label="Alasan batal" wide>
                {sale.cancelReason}
              </DetailItem>
            )}
          </DetailList>
          <SaleItems sale={sale} />
        </CardContent>
      </Card>
      <RecordHistory record={sale}>
        {sale.finalizedAt && (
          <DetailItem label="Difinalkan">
            <ActorTime at={sale.finalizedAt} actor={sale.finalizedByName} />
          </DetailItem>
        )}
        {sale.cancelledAt && (
          <DetailItem label="Dibatalkan">
            <ActorTime at={sale.cancelledAt} actor={sale.cancelledByName} />
          </DetailItem>
        )}
      </RecordHistory>
      {sale.status === "FINAL" && sale.number && can(actor, "example-sale:cancel") && (
        <ActionCard
          title="Batalkan"
          description="Untuk penjualan yang salah atau tidak jadi. Nomor dan datanya tetap ada."
        >
          <ExampleSaleCancelAction id={sale.id} number={sale.number} />
        </ActionCard>
      )}
    </>
  );
}

// HP: jumlah × harga tampil di bawah nama barang, jadi tabel tidak perlu digeser.
function SaleItems({ sale }: { sale: ExampleSaleDetail }) {
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Barang</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Jumlah</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Harga</TableHead>
            <TableHead className="text-right">Subtotal</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sale.items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="whitespace-normal">
                {item.itemName}
                <span className="block text-xs text-muted-foreground tabular-nums sm:hidden">
                  {formatNumber(item.quantity)} × {formatRupiah(item.unitPrice)}
                </span>
              </TableCell>
              <TableCell className="hidden text-right tabular-nums sm:table-cell">
                {formatNumber(item.quantity)}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums sm:table-cell">
                {formatRupiah(item.unitPrice)}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatRupiah(lineSubtotal(item))}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
            <TableCell className="hidden sm:table-cell" colSpan={2} />
            <TableCell className="text-right tabular-nums">{formatRupiah(sale.total)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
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
