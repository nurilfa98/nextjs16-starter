// [multi-tenant] Seluruh file ini khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Tab di halaman platform Superadmin: Usaha · Tagihan · Error Log · Pengaturan.
// Pengganti kotak menu, karena halaman platform tidak berada di bawah usaha mana
// pun. Hanya tampil di halaman platform (isPlatformPath), tidak di Profil/Notifikasi.
// `pending` = tagihan menunggu konfirmasi, `newErrors` = masalah error berstatus Baru.
//
// Client Component karena butuh usePathname().

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isPlatformPath, matchesPath, PLATFORM_PAGES } from "./nav-config";

export function PlatformNav({ pending, newErrors }: { pending: number; newErrors: number }) {
  const pathname = usePathname();
  if (!isPlatformPath(pathname)) return null;

  return (
    <nav aria-label="Menu platform" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b">
        {PLATFORM_PAGES.map((page) => {
          const active = matchesPath(pathname, page.href);
          return (
            <li key={page.href}>
              <Link
                href={page.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "border-brand text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {page.title}
                {page.href === "/billing" && pending > 0 && (
                  <span className="rounded-full bg-brand px-1.5 text-[11px] text-brand-foreground tabular-nums">
                    {pending}
                  </span>
                )}
                {page.href === "/error-logs" && newErrors > 0 && (
                  <span className="rounded-full bg-rose-600 px-1.5 text-[11px] text-white tabular-nums">
                    {newErrors}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
