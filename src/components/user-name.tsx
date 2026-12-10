// Nama pengguna di riwayat/data (pelaku audit log, "Dibuat oleh", dst). Pengguna
// tidak pernah dihapus, hanya dinonaktifkan; yang nonaktif diberi ikon kecil abu-abu
// dengan keterangan. Keterangan memakai Popover openOnHover (bukan Tooltip) agar di
// HP bisa dibuka dengan ketukan.
//
//   <UserName name={row.createdByName} isActive={row.createdByActive} />
//
// Data dari server: pakai actorDisplay() (lib/actor.ts) supaya akun Superadmin
// tersamar.

"use client";

import { UserRoundXIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function UserName({ name, isActive, className }: { name: string; isActive: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1", className)}>
      <span className="truncate">{name}</span>
      {!isActive && (
        <Popover>
          <PopoverTrigger
            openOnHover
            delay={150}
            aria-label="Pengguna nonaktif"
            // relative z-10: tetap bisa diklik di atas link baris yang direntangkan.
            className="relative z-10 inline-flex shrink-0 rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserRoundXIcon className="size-3.5" />
          </PopoverTrigger>
          <PopoverContent side="top" className="w-auto px-2.5 py-1.5 text-xs">
            Pengguna ini sudah nonaktif
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}
