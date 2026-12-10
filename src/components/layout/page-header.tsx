// Judul + deskripsi di bagian atas setiap halaman, supaya tampilannya seragam.
//
// Komponen ini statis (tidak membaca cookie/database), jadi ikut dirender saat
// build dan ikut di-prefetch. Saat link menu diklik, judul halaman
// langsung muncul tanpa menunggu server.

// `badge` (opsional) = status (Draf, Nonaktif, ...) di ujung kanan baris deskripsi, di HP juga.
// `action` (opsional) = tombol di kanan judul, misalnya "Tambah pengguna".
// Di HP tombol turun ke bawah judul.

import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  badge,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    // HP: jarak ke isi halaman 12px, sama dengan jarak tombol Filter ke daftar di DataTable (gap-4 di
    // <main> dikurangi -mb-1). Tombol Tambah di HP berupa tombol mengambang (AddButton), jadi
    // wadahnya dilebur (contents) agar tidak menambah jarak.
    <div className="flex flex-col gap-3 max-sm:-mb-1 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {(description || badge) && (
          <div className="flex items-center gap-3">
            {description && <p className="min-w-0 text-sm text-muted-foreground">{description}</p>}
            {badge && <div className="ml-auto shrink-0">{badge}</div>}
          </div>
        )}
      </div>
      {action && <div className="shrink-0 max-sm:has-data-[slot=add-fab]:contents">{action}</div>}
    </div>
  );
}
