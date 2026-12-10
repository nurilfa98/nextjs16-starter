// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Spanduk pengingat langganan di atas konten (semua halaman), docs/MULTI-TENANT.md
// bagian 7:
// - H-7 sebelum masa gratis/langganan habis: amber.
// - Terkunci (sudah habis): merah, admin usaha diarahkan ke halaman Langganan.
// Tidak tampil bila masih lama atau user tidak punya usaha aktif. Akun platform tidak
// melihatnya (status usaha ada di detail usaha). Pengguna biasa tidak bisa
// memperpanjang, jadi hanya diberi tahu.

import { AlertTriangleIcon, CreditCardIcon } from "lucide-react";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { isSuperadmin } from "@/lib/auth/roles";
import { formatDate } from "@/lib/dates";

export function SubscriptionBanner({ user }: { user: CurrentUser }) {
  const tenant = user.activeTenant;
  if (!tenant || isSuperadmin(user.role) || !(tenant.access.needsReminder || tenant.access.locked)) return null;
  const { access } = tenant;
  const canRenew = can(user, "subscription:view");

  const title = access.locked
    ? "Masa berlangganan habis"
    : access.status === "TRIAL"
      ? `Masa gratis berakhir ${formatDate(access.until)}`
      : `Langganan berakhir ${formatDate(access.until)}`;

  const description = access.locked
    ? canRenew
      ? "Pilih paket dan lakukan pembayaran agar aplikasi bisa dipakai kembali."
      : "Hubungi admin untuk memperpanjang langganan."
    : `${Math.max(access.daysLeft, 0)} hari lagi. Perpanjang sekarang agar tidak terputus.`;

  return (
    <Alert variant={access.locked ? "destructive" : "default"}>
      <AlertTriangleIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{description}</span>
        {canRenew && (
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/subscription" />}>
            <CreditCardIcon />
            Lihat paket
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
