// [multi-tenant] Seluruh folder features/tenants khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Daftar kartu usaha dengan kolom pencarian yang menyaring langsung di browser
// (nama, jenis usaha, nama admin). Kartunya dirender server (TenantCard) lalu
// dikirim sebagai `card`, sehingga tombol "Buka" tetap <form action>.
//
// Client Component karena pencarian disaring saat mengetik.

"use client";

import { SearchIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { TENANT_LABEL } from "@/lib/tenancy";

export type TenantSearchEntry = { key: string; searchText: string; card: ReactNode };

export function TenantSearchList({ entries }: { entries: TenantSearchEntry[] }) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = entries.filter((entry) => words.every((word) => entry.searchText.toLowerCase().includes(word)));

  return (
    <div className="flex flex-col gap-4">
      <div className="relative max-w-sm">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label={`Cari ${TENANT_LABEL.toLowerCase()}`}
          placeholder={`Cari ${TENANT_LABEL.toLowerCase()}, jenis, atau admin`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="pl-9"
        />
      </div>
      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {TENANT_LABEL} &quot;{query}&quot; tidak ditemukan.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((entry) => (
            <div key={entry.key}>{entry.card}</div>
          ))}
        </div>
      )}
    </div>
  );
}
