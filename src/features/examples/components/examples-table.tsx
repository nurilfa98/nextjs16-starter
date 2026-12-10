// Tabel daftar Example (Client Component, memakai components/data-table).
//
// - Pencarian berjalan di browser atas data yang sudah dimuat.
// - Filter di panel "Filter" disimpan di URL dan diterapkan di server (queries.ts).
// - Layar lebar: tabel. HP (< md): kartu, seluruh kartu bisa diklik.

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
import { ToneBadge } from "@/components/tone-badge";
import { formatRupiah } from "@/lib/format";
import {
  EXAMPLE_CATEGORY_LABELS,
  EXAMPLE_CATEGORY_VALUES,
  EXAMPLE_STATUS_LABELS,
  EXAMPLE_STATUS_TONES,
  EXAMPLE_STATUS_VALUES,
} from "../constants";
import type { ExampleItem } from "../queries";
import type { ExampleFilters } from "../schemas";

export type ExampleRow = ExampleItem;

const column = createDataTableColumns<ExampleRow>();

const titleColumn = column.accessor("name", {
  header: "Nama",
  sortFn: "text",
  cell: ({ row }) => (
    <div className="flex items-center gap-2">
      <Link href={`/examples/${row.original.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
        {row.original.name}
      </Link>
      {!row.original.isActive && <ToneBadge tone="pending">Nonaktif</ToneBadge>}
    </div>
  ),
});

const numberColumn = column.accessor("number", {
  header: "Nomor",
  sortFn: "text",
  meta: { className: "hidden sm:table-cell whitespace-nowrap" },
  cell: ({ getValue }) => {
    const value = getValue();
    return value;
  },
});

const categoryColumn = column.accessor("category", {
  header: "Kategori",
  enableSorting: false,
  meta: { className: "hidden md:table-cell whitespace-nowrap" },
  cell: ({ getValue }) => {
    const value = getValue();
    return EXAMPLE_CATEGORY_LABELS[value];
  },
});

const statusColumn = column.accessor("status", {
  header: "Status",
  enableSorting: false,
  meta: { className: "hidden md:table-cell whitespace-nowrap" },
  cell: ({ getValue }) => {
    const value = getValue();
    return <ToneBadge tone={EXAMPLE_STATUS_TONES[value]}>{EXAMPLE_STATUS_LABELS[value]}</ToneBadge>;
  },
});

const amountColumn = column.accessor("amount", {
  header: "Nominal",
  sortFn: "basic",
  meta: { className: "hidden md:table-cell whitespace-nowrap text-right tabular-nums" },
  cell: ({ getValue }) => {
    const value = getValue();
    return formatRupiah(value);
  },
});

const openColumn = column.display({
  id: "open",
  header: () => <span className="sr-only">Detail</span>,
  meta: { className: "w-10" },
  cell: () => <ChevronRightIcon className="size-4 text-muted-foreground" />,
});

// Dibuat sekali di luar komponen (wajib stabil untuk TanStack Table v9).
const COLUMNS = column.columns([titleColumn, numberColumn, categoryColumn, statusColumn, amountColumn, openColumn]);
const SEARCHABLE = ["name", "number"] as const;

const CATEGORY_FILTER_OPTIONS: FilterOption[] = [
  { value: FILTER_ALL, label: "Semua kategori" },
  ...EXAMPLE_CATEGORY_VALUES.map((value) => ({ value, label: EXAMPLE_CATEGORY_LABELS[value] })),
];

const STATUS_FILTER_OPTIONS: FilterOption[] = [
  { value: FILTER_ALL, label: "Semua status" },
  ...EXAMPLE_STATUS_VALUES.map((value) => ({ value, label: EXAMPLE_STATUS_LABELS[value] })),
];

const ACTIVE_FILTER_OPTIONS: FilterOption[] = [
  { value: FILTER_ALL, label: "Semua" },
  { value: "1", label: "Aktif" },
  { value: "0", label: "Nonaktif" },
];

export function ExamplesTable({ rows, filters }: { rows: ExampleRow[]; filters: ExampleFilters }) {
  const { setFilters, pending } = useUrlFilters();
  const activeFilterCount = [filters.category, filters.status, filters.active].filter(Boolean).length;

  return (
    <DataTable
      columns={COLUMNS}
      data={rows}
      searchableColumns={SEARCHABLE}
      searchPlaceholder="Cari nama"
      emptyMessage={activeFilterCount > 0 ? "Tidak ada data pada filter ini." : "Belum ada example."}
      renderCard={(row) => <ExampleCard row={row} />}
      activeFilterCount={activeFilterCount}
      pending={pending}
      filters={
        <DataTableFilters
          canReset={activeFilterCount > 0}
          pending={pending}
          onReset={() => setFilters({ category: undefined, status: undefined, active: undefined })}
        >
          <DataTableFilterSelect
            label="Kategori"
            value={filters.category ?? FILTER_ALL}
            options={CATEGORY_FILTER_OPTIONS}
            onValueChange={(category) => setFilters({ category })}
          />
          <DataTableFilterSelect
            label="Status"
            value={filters.status ?? FILTER_ALL}
            options={STATUS_FILTER_OPTIONS}
            onValueChange={(status) => setFilters({ status })}
          />
          <DataTableFilterSelect
            label="Status aktif"
            value={filters.active ?? FILTER_ALL}
            options={ACTIVE_FILTER_OPTIONS}
            onValueChange={(active) => setFilters({ active })}
          />
        </DataTableFilters>
      }
    />
  );
}

// Kartu satu data untuk HP (link dibentangkan lewat ::after). Isinya sama dengan kolom tabel.
function ExampleCard({ row }: { row: ExampleRow }) {
  return (
    <div className="relative flex flex-col gap-2 rounded-lg border bg-card p-3 transition-colors hover:bg-muted/50">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/examples/${row.id}`}
          className="truncate font-medium after:absolute after:inset-0 hover:underline"
        >
          {row.name}
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          <ToneBadge tone={EXAMPLE_STATUS_TONES[row.status]}>{EXAMPLE_STATUS_LABELS[row.status]}</ToneBadge>
          {!row.isActive && <ToneBadge tone="pending">Nonaktif</ToneBadge>}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t pt-2 text-xs">
        <div className="min-w-0">
          <dt className="text-muted-foreground">Nomor</dt>
          <dd className="truncate">{row.number}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">Kategori</dt>
          <dd className="truncate">{EXAMPLE_CATEGORY_LABELS[row.category]}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">Nominal</dt>
          <dd className="truncate tabular-nums">{formatRupiah(row.amount)}</dd>
        </div>
      </dl>
    </div>
  );
}
