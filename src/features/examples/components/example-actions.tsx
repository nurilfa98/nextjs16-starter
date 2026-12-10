// Tombol Nonaktifkan/Aktifkan dan Hapus di halaman detail example. Meminta konfirmasi
// lewat ActionDialog (components/action-dialog.tsx); hasilnya tampil sebagai toast.

"use client";

import { useRouter } from "next/navigation";
import { ActionDialog } from "@/components/action-dialog";
import { deleteExample, setExampleActive } from "../actions";
import type { ExampleItem } from "../queries";

// Hapus permanen. Ditolak server bila data masih dipakai data lain.
export function ExampleDeleteAction({ example }: { example: ExampleItem }) {
  const router = useRouter();
  return (
    <ActionDialog
      label="Hapus"
      variant="destructive"
      title={`Hapus ${example.name}?`}
      description="Data dihapus permanen dan tidak bisa dikembalikan."
      confirmLabel="Hapus permanen"
      successMessage="Example dihapus."
      onConfirm={() => deleteExample(example.id)}
      onSuccess={() => router.push("/examples")}
    />
  );
}

export function ExampleActiveAction({ example }: { example: ExampleItem }) {
  const active = example.isActive;
  return (
    <ActionDialog
      label={active ? "Nonaktifkan" : "Aktifkan"}
      variant="outline"
      title={active ? `Nonaktifkan ${example.name}?` : `Aktifkan ${example.name}?`}
      description={
        active
          ? "Data tidak muncul lagi di pilihan saat membuat data baru. Riwayat yang sudah ada tetap utuh."
          : "Data muncul kembali di pilihan."
      }
      confirmLabel={active ? "Nonaktifkan" : "Aktifkan"}
      successMessage={active ? "Example dinonaktifkan." : "Example diaktifkan."}
      onConfirm={() => setExampleActive(example.id, !active)}
    />
  );
}
