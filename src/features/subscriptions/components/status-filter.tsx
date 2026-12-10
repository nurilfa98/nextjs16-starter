// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Chip filter status tagihan di atas daftar (Semua · Menunggu konfirmasi · Kurang
// bayar · Lunas · Ditolak). Link biasa (?status=…), jadi pilihan tersimpan di URL.
// `keep` = parameter URL lain yang dipertahankan (mis. ?tenantId=). Tanpa "use client".

import Link from "next/link";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_STATUS_LABELS, SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "../constants";

export function StatusFilter({
  basePath,
  status,
  keep = {},
}: {
  basePath: string;
  status?: SubscriptionStatus;
  keep?: Record<string, string | undefined>;
}) {
  const hrefOf = (next?: SubscriptionStatus) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(keep)) if (value) params.set(key, value);
    if (next) params.set("status", next);
    const text = params.toString();
    return text ? `${basePath}?${text}` : basePath;
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter status tagihan">
      {[undefined, ...SUBSCRIPTION_STATUSES].map((item) => (
        <Link
          key={item ?? "ALL"}
          href={hrefOf(item)}
          aria-current={item === status ? "page" : undefined}
          className={cn(
            "inline-flex h-8 items-center rounded-full border px-3 text-sm font-medium transition-colors",
            item === status ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
          )}
        >
          {item ? SUBSCRIPTION_STATUS_LABELS[item] : "Semua"}
        </Link>
      ))}
    </div>
  );
}
