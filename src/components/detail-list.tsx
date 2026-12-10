// Daftar "label: nilai" untuk tampilan baca saja di halaman detail (pengguna tanpa
// hak ubah, ringkasan). Tanpa "use client".
//
//   <DetailList>
//     <DetailItem label="Nomor HP">{formatPhone(user.phoneNumber)}</DetailItem>
//   </DetailList>

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Dua kolom di semua ukuran layar (HP juga). `wide` = satu baris penuh, untuk teks panjang
// seperti catatan.
export function DetailList({ children }: { children: ReactNode }) {
  return <dl className="grid max-w-xl grid-cols-2 gap-x-6 gap-y-4">{children}</dl>;
}

export function DetailItem({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 text-sm", wide && "col-span-2")}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
