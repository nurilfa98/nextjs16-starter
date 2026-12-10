// Kartu satu aksi di halaman detail (Nonaktifkan, Hapus, Batalkan): judul & deskripsi di kiri,
// tombol di kanan sejajar deskripsi. Di HP tombol turun ke bawah, tetap rata kanan.
//
//   <ActionCard title="Hapus" description="Hapus permanen, ...">
//     <ProductDeleteAction product={product} />
//   </ActionCard>

import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";

export function ActionCard({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="flex flex-col gap-1">
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <div className="flex shrink-0 justify-end">{children}</div>
      </CardContent>
    </Card>
  );
}
