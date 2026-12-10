// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Kartu satu usaha di halaman /tenants (akun platform). Server Component.
//
//   ┌──────────────────────────────────────┐
//   │ [ikon] Nama usaha                >   │  klik kartu = detail usaha
//   │        Admin: Budi                   │
//   ├──────────────────────────────────────┤
//   │ 3 pengguna                           │
//   │ Toko kelontong · Bergabung 3 Jan     │
//   │ [Buka →]                   (Status)  │  Buka = masuk ke usaha
//   └──────────────────────────────────────┘
//
// Seluruh kartu bisa diklik lewat link nama yang direntangkan
// (after:absolute inset-0), sedangkan tombol "Buka" diletakkan di atasnya
// (relative z-10) agar tetap bisa diklik sendiri.

import { Building2Icon, CalendarClockIcon, ChevronRightIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { formatShortDate } from "@/lib/dates";
import type { TenantAccess } from "@/lib/subscription-access";
import { cn } from "@/lib/utils";
import type { TenantListItem } from "../queries";
import { EnterTenantButton } from "./enter-tenant-button";
import { TenantStatusBadge } from "./tenant-status-badge";

// Masa aktif satu baris, dipakai kartu dan halaman detail usaha.
export function accessLabel(access: TenantAccess) {
  const { until, daysLeft, status } = access;
  const left = daysLeft <= 0 ? "berakhir hari ini" : `${daysLeft} hari lagi`;
  switch (status) {
    case "TRIAL":
      return `Gratis s.d. ${formatShortDate(until)} · ${left}`;
    case "ACTIVE":
      return `Aktif s.d. ${formatShortDate(until)} · ${left}`;
    case "EXPIRED":
      return `Habis sejak ${formatShortDate(until)}, akses dikunci`;
  }
}

export function TenantCard({ tenant, opened }: { tenant: TenantListItem; opened: boolean }) {
  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl bg-card text-sm ring-1 ring-border transition-shadow focus-within:ring-2 focus-within:ring-ring hover:ring-2 hover:ring-brand/50",
        opened && "ring-2 ring-brand",
        !tenant.isActive && "opacity-80",
      )}
    >
      <div className="flex items-center gap-3 border-b bg-brand/5 p-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-foreground">
          <Building2Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <Link
            href={`/tenants/${tenant.id}`}
            className="block truncate font-semibold outline-none after:absolute after:inset-0"
          >
            {tenant.name}
          </Link>
          <p
            className={cn(
              "truncate text-xs",
              tenant.adminNames.length ? "text-muted-foreground" : "text-amber-700 dark:text-amber-300",
            )}
          >
            {tenant.adminNames.length ? `Admin: ${tenant.adminNames.join(", ")}` : "Belum ada admin"}
          </p>
        </div>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <p className="inline-flex items-center gap-1.5 font-medium">
            <UsersIcon className="size-4 text-muted-foreground" />
            {tenant.userCount} pengguna
          </p>
          <p className="text-xs text-muted-foreground">
            {tenant.businessType ? `${tenant.businessType} · ` : ""}Bergabung {formatShortDate(tenant.createdAt)}
          </p>
        </div>

        <p
          className={cn(
            "flex items-center gap-1.5 text-xs font-medium",
            tenant.access.status === "EXPIRED" && "text-rose-700 dark:text-rose-300",
            tenant.access.needsReminder && "text-amber-700 dark:text-amber-300",
          )}
        >
          <CalendarClockIcon className="size-3.5 shrink-0" />
          {accessLabel(tenant.access)}
        </p>

        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <div className="relative z-10">
            <EnterTenantButton tenantId={tenant.id} active={opened} size="sm" />
          </div>
          <TenantStatusBadge isActive={tenant.isActive} />
        </div>
      </div>
    </article>
  );
}
