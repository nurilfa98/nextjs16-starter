// Tombol Tambah di halaman daftar, dipasang di `action` PageHeader:
// - Tablet & desktop: tombol biasa di kanan judul ("Tambah", "Tambah pengguna", ...).
// - HP: tombol bulat "+" mengambang di kanan bawah (mudah dijangkau ibu jari), ditumpuk di
//   atas tombol menu bila tombol menu tampil. Ruang bawah konten ditambah oleh layout (app).
//
//   <PageHeader title="Pengguna" action={<AddButton href="/users/new" label="Tambah pengguna" />} />

"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isMenuFabVisible } from "@/components/layout/menu-fab";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AddButton({ href, label = "Tambah" }: { href: string; label?: string }) {
  const stacked = isMenuFabVisible(usePathname());
  return (
    <>
      <Button nativeButton={false} render={<Link href={href} />} className="max-sm:hidden">
        <PlusIcon />
        {label}
      </Button>
      <Button
        variant="brand"
        size="icon-lg"
        nativeButton={false}
        render={<Link href={href} />}
        aria-label={label}
        title={label}
        data-slot="add-fab"
        className={cn(
          "fixed right-4 z-30 size-12 rounded-full shadow-lg sm:hidden",
          // Tombol menu: 48px di bottom max(1rem, safe-area); "+" di atasnya dengan jarak 12px.
          stacked
            ? "bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.75rem)]"
            : "bottom-[max(1rem,env(safe-area-inset-bottom))]",
        )}
      >
        <PlusIcon className="size-6" />
      </Button>
    </>
  );
}
