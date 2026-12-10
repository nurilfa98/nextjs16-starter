// Kotak menu di halaman / (tepat setelah login): kolom pencarian, lalu kartu
// menu yang boleh dibuka user. Setiap kartu berisi ikon, judul, dan deskripsi
// singkat (MenuItem.description di nav-config.ts) agar user tahu isi menunya.
//
//   ┌──────────┐ ┌──────────┐
//   │  [ikon]  │ │  [ikon]  │   2 kolom di HP, 3 kolom di layar >= sm
//   │ Pengguna │ │ Audit Log│
//   │ Akun &…  │ │ Riwayat… │   deskripsi: teks kecil abu-abu, maksimal 2 baris
//   └──────────┘ └──────────┘
//
// Client Component karena pencarian disaring langsung di browser saat
// mengetik. Komponen ini menerima `role` user dari server, bukan daftar menu,
// karena ikon lucide adalah fungsi yang tidak bisa dikirim dari Server
// Component ke Client Component. Menu yang tampil disaring dengan canSeeMenu()
// (nav-config.ts). Pencarian mencocokkan judul, deskripsi, dan kata kunci.
//
// Enter di kolom pencarian membuka menu pertama yang cocok.
// [multi-tenant:start]
//
// Mode multi tenant: `locked` = langganan usaha habis. Semua menu tetap tampil dengan
// ikon gembok, tetapi selain Langganan mengarah ke /subscription?from=… yang
// menjelaskan menu itu belum bisa dibuka.
// [multi-tenant:end]

"use client";

import { SearchIcon } from "lucide-react";
import { LockIcon } from "lucide-react"; // [multi-tenant]
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { canSeeMenu, MENU_ITEMS, type MenuItem } from "./nav-config";

function matches(item: MenuItem, query: string) {
  const text = [item.title, item.description, ...(item.keywords ?? [])].join(" ").toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}

export function MenuLauncher({
  role,
  locked = false, // [multi-tenant]
}: {
  role: Role;
  locked?: boolean; // [multi-tenant]
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  // Goyangan hanya saat halaman / baru dibuka. Begitu user mulai mencari, mati
  // dan tidak dinyalakan lagi sampai halaman ini dibuka ulang.
  const [shouldWiggle, setShouldWiggle] = useState(true);

  // Next.js menyembunyikan halaman yang ditinggalkan (Activity), bukan di-unmount,
  // sehingga state pencarian ikut tersimpan. Cleanup ini mengosongkan pencarian
  // saat halaman disembunyikan, jadi saat kembali ke / semua menu tampil lagi
  // dan goyangannya diputar ulang.
  useLayoutEffect(() => {
    return () => {
      setQuery("");
      setShouldWiggle(true);
    };
  }, []);

  const allowed = MENU_ITEMS.filter((item) => canSeeMenu({ role }, item));
  const visible = allowed.filter((item) => matches(item, query));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (visible[0]) router.push(visible[0].href);
  }

  return (
    <div className="flex flex-col gap-3">
      <form role="search" onSubmit={handleSubmit} className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Cari menu"
          placeholder="Cari menu, misalnya: pengguna"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setShouldWiggle(false);
          }}
          className="h-11 pl-9"
        />
      </form>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Menu &quot;{query}&quot; tidak ditemukan.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {/* Jeda goyangan bertahap agar kartu terlihat berurutan saat halaman dibuka. */}
          {visible.map((item, index) => (
            <li key={item.href}>
              <MenuTile
                item={item}
                locked={locked && item.href !== "/subscription"} // [multi-tenant]
                wiggle={shouldWiggle}
                delayMs={index * 35}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Kartu satu menu. Seluruh kartu adalah link (target sentuh jauh di atas 44px).
function MenuTile({
  item,
  wiggle,
  delayMs,
  locked = false, // [multi-tenant]
}: {
  item: MenuItem;
  wiggle: boolean;
  delayMs: number;
  locked?: boolean; // [multi-tenant]
}) {
  return (
    <Link
      href={locked ? `/subscription?from=${encodeURIComponent(item.href)}` : item.href} // [multi-tenant]
      // [single-tenant] href={item.href}
      style={{ animationDelay: `${delayMs}ms` }}
      className={cn(
        "group flex h-full flex-col items-center gap-3 rounded-xl border bg-card p-4 text-center transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-brand/40 hover:bg-brand/5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring active:scale-95 sm:p-5",
        wiggle && "menu-wiggle",
        locked && "relative opacity-70", // [multi-tenant]
      )}
    >
      {/* [multi-tenant:start] */}
      {locked && <LockIcon className="absolute top-3 right-3 size-3.5 text-muted-foreground" aria-label="Terkunci" />}
      {/* [multi-tenant:end] */}
      <span className="flex size-12 items-center justify-center rounded-xl bg-brand/10 text-brand transition-colors group-hover:bg-brand group-hover:text-brand-foreground">
        <item.icon className="size-6" />
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{item.title}</span>
        <span className="line-clamp-2 text-xs text-muted-foreground">{item.description}</span>
      </span>
    </Link>
  );
}

export function MenuLauncherSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
