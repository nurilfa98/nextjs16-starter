// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Daftar tagihan langganan sebagai kartu. Dua pemakaian:
// - `platform` (halaman Tagihan, admin platform): semua usaha, dengan nama usaha dan
//   tombol Terima/Tolak untuk pembayaran yang menunggu konfirmasi.
// - tanpa `platform` (riwayat di halaman Langganan / detail usaha): satu usaha.
// Yang perlu tindakan (menunggu konfirmasi, kurang bayar) sudah diurutkan paling atas
// oleh query. Server Component; aksi per baris ada di billing-row-actions.tsx.

import { formatRupiah } from "@/lib/format";
import { PLAN_LABELS } from "../constants";
import type { SubscriptionItem } from "../queries";
import { BillingRowActions } from "./billing-row-actions";
import { SubscriptionStatusBadge } from "./subscription-badges";

export function SubscriptionsList({
  subscriptions,
  platform = false,
  emptyMessage = "Belum ada tagihan.",
}: {
  subscriptions: SubscriptionItem[];
  platform?: boolean;
  emptyMessage?: string;
}) {
  if (subscriptions.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {subscriptions.map((item) => (
        <li
          key={item.id}
          className="flex flex-col gap-3 rounded-lg border bg-card p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              {platform && <span className="font-semibold">{item.tenantName}</span>}
              <span className={platform ? "text-muted-foreground" : "font-semibold"}>{PLAN_LABELS[item.months]}</span>
              <SubscriptionStatusBadge status={item.status} />
            </div>
            <p className="text-muted-foreground tabular-nums">
              Tagihan {formatRupiah(item.price)}
              {item.amountPaid > 0 && item.amountPaid < item.price && `, diterima ${formatRupiah(item.amountPaid)}`}
              {item.periodLabel && ` · Periode ${item.periodLabel}`}
            </p>
            <p className="text-xs text-muted-foreground">
              Dibuat {item.createdAtLabel}
              {item.paidAtLabel && ` · Lunas ${item.paidAtLabel}`}
              {item.note && ` · ${item.note}`}
            </p>
            {item.status === "REJECTED" && item.rejectionNote && (
              <p className="text-rose-700 dark:text-rose-300">
                Ditolak{item.rejectedAtLabel ? ` ${item.rejectedAtLabel}` : ""}: {item.rejectionNote}
              </p>
            )}
          </div>
          {platform && item.pendingPayment && <BillingRowActions subscription={item} />}
        </li>
      ))}
    </ul>
  );
}
