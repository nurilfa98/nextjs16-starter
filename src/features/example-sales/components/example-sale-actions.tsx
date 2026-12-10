// Tombol Batalkan (penjualan final, wajib alasan) dan Hapus (draf) di halaman detail.

"use client";

import { useRouter } from "next/navigation";
import { ActionDialog, ReasonField } from "@/components/action-dialog";
import { cancelExampleSale, deleteExampleSale } from "../actions";

export function ExampleSaleCancelAction({ id, number }: { id: string; number: string }) {
  return (
    <ActionDialog
      label="Batalkan penjualan"
      variant="destructive"
      title={`Batalkan ${number}?`}
      description="Status menjadi Batal dan tidak bisa dikembalikan. Datanya tetap tersimpan."
      confirmLabel="Batalkan penjualan"
      successMessage="Penjualan dibatalkan."
      onConfirm={(formData) => cancelExampleSale(id, formData)}
    >
      {(fieldError) => (
        <ReasonField label="Alasan" placeholder="Misal: salah input jumlah" error={fieldError("reason")} />
      )}
    </ActionDialog>
  );
}

export function ExampleSaleDeleteAction({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ActionDialog
      label="Hapus draf"
      variant="destructive"
      title="Hapus draf ini?"
      description="Draf dihapus permanen dan tidak bisa dikembalikan."
      confirmLabel="Hapus permanen"
      successMessage="Draf dihapus."
      onConfirm={() => deleteExampleSale(id)}
      onSuccess={() => router.push("/example-sales")}
    />
  );
}
