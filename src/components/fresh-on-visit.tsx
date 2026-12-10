// Form di dalamnya selalu mulai dari awal setiap kali halaman dibuka lewat link atau menu.
//
// Next.js menyimpan halaman yang ditinggalkan beserta isian formnya (React <Activity>). Tanpa
// ini, membuka "Tambah" lagi setelah menyimpan menampilkan data sebelumnya (mudah tersimpan
// ganda), dan form ubah menampilkan ketikan lama yang belum disimpan. Tombol Back/Forward
// browser tetap mengembalikan isian.
//
//   <FreshOnVisit>
//     <ProductForm />
//   </FreshOnVisit>
//
// Referensi: node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-router.md (bfcacheId)

"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

export function FreshOnVisit({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
