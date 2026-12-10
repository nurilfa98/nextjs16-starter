// Tabel daftar Example Penjualan. Pola sama dengan features/examples; bedanya data dibatasi
// satu bulan (filter Bulan selalu terisi) karena transaksi terus bertambah.

"use client";

import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { createDataTableColumns, DataTable } from "@/components/data-table/data-table";
import {
  DataTableFilters,
  DataTableFilterSelect,
  FILTER_ALL,
  useUrlFilters,
  type FilterOption,
} from "@/components/data-table/data-table-filters";
import { MonthPicker } from "@/components/date-picker";
import { Field, FieldLabel } from "@/components/ui/field";
import { formatDateOnly, formatRupiah, MONTH_NAMES } from "@/lib/format";
import { EXAMPLE_SALE_STATUS_LABELS, EXAMPLE_SALE_STATUS_VALUES } from "../constants";
import type { ExampleSaleListItem } from "../queries";
import type { ExampleSaleFilters } from "../schemas";
import { ExampleSaleStatusBadge } from "./example-sale-status-badge";

const column = createDataTableColumns<ExampleSaleListItem>();

// Dibuat sekali di luar komponen (wajib stabil untuk TanStack Table v9).
const COLUMNS = column.columns([
  column.accessor("customerName", {
    header: "Pelanggan",
    sortFn: "text",
    cell: ({ row }) => (
      <Link
        href={`/example-sales/${row.original.id}`}
        className="font-medium after:absolute after:inset-0 hover:underline"
      >
        {row.original.customerName}
      </Link>
    ),
  }),
  column.accessor("number", {
    header: "Nomor",
    sortFn: "text",
    meta: { className: "whitespace-nowrap" },
    cell: ({ getValue }) => getValue() ?? "-",
  }),
  column.accessor("saleDate", {
    header: "Tanggal",
    sortFn: "basic",
    meta: { className: "whitespace-nowrap" },
    cell: ({ getValue }) => formatDateOnly(getValue()),
  }),
  column.accessor("status", {
    header: "Status",
    enableSorting: false,
    meta: { className: "whitespace-nowrap" },
    cell: ({ getValue }) => <ExampleSaleStatusBadge status={getValue()} />,
  }),
  column.accessor("total", {
    header: "Total",
    sortFn: "basic",
    meta: { className: "whitespace-nowrap text-right tabular-nums" },
    cell: ({ getValue }) => formatRupiah(getValue()),
  }),
  column.display({
    id: "open",
    header: () => <span className="sr-only">Detail</span>,
    meta: { className: "w-10" },
    cell: () => <ChevronRightIcon className="size-4 text-muted-foreground" />,
  }),
]);
const SEARCHABLE = ["customerName", "number"] as const;

const STATUS_FILTER_OPTIONS: FilterOption[] = [
  { value: FILTER_ALL, label: "Semua status" },
  ...EXAMPLE_SALE_STATUS_VALUES.map((value) => ({ value, label: EXAMPLE_SALE_STATUS_LABELS[value] })),
];

export function ExampleSalesTable({
  rows,
  filters,
  currentMonth,
}: {
  rows: ExampleSaleListItem[];
  filters: ExampleSaleFilters;
  currentMonth: string;
}) {
  const { setFilters, pending } = useUrlFilters();
  const [year, month] = filters.month.split("-").map(Number);
  const period = `${MONTH_NAMES[month - 1]} ${year}`;

  return (
    <DataTable
      columns={COLUMNS}
      data={rows}
      searchableColumns={SEARCHABLE}
      searchPlaceholder="Cari pelanggan atau nomor"
      emptyMessage={`Tidak ada penjualan pada ${period}${filters.status ? " dengan status ini" : ""}.`}
      renderCard={(row) => <ExampleSaleCard row={row} />}
      // Bulan selalu menyaring data, jadi selalu dihitung.
      activeFilterCount={filters.status ? 2 : 1}
      pending={pending}
      filters={
        <DataTableFilters
          canReset={!!filters.status || filters.month !== currentMonth}
          pending={pending}
          onReset={() => setFilters({ month: undefined, status: undefined })}
        >
          <Field>
            <FieldLabel htmlFor="filter-month">Bulan</FieldLabel>
            <MonthPicker
              id="filter-month"
              value={filters.month}
              clearable={false}
              onValueChange={(value) => setFilters({ month: value || undefined })}
            />
          </Field>
          <DataTableFilterSelect
            label="Status"
            value={filters.status ?? FILTER_ALL}
            options={STATUS_FILTER_OPTIONS}
            onValueChange={(status) => setFilters({ status })}
          />
        </DataTableFilters>
      }
    />
  );
}

// Kartu satu penjualan untuk HP (link dibentangkan lewat ::after).
function ExampleSaleCard({ row }: { row: ExampleSaleListItem }) {
  return (
    <div className="relative flex flex-col gap-2 rounded-lg border bg-card p-3 transition-colors hover:bg-muted/50">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/example-sales/${row.id}`}
          className="truncate font-medium after:absolute after:inset-0 hover:underline"
        >
          {row.customerName}
        </Link>
        <ExampleSaleStatusBadge status={row.status} />
      </div>
      <div className="flex items-end justify-between gap-2 border-t pt-2 text-xs">
        <div className="min-w-0 text-muted-foreground">
          <p>{formatDateOnly(row.saleDate)}</p>
          {row.number && <p className="truncate">{row.number}</p>}
        </div>
        <p className="text-sm font-medium tabular-nums">{formatRupiah(row.total)}</p>
      </div>
    </div>
  );
}
