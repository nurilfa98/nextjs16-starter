// Tombol "Reset password" dan "Nonaktifkan/Aktifkan" di halaman detail
// pengguna. Pengguna tidak dihapus, hanya dinonaktifkan (namanya tetap tampil di
// riwayat dengan tanda nonaktif). Keduanya berdampak besar, jadi selalu meminta konfirmasi
// lewat ActionDialog (components/action-dialog.tsx); hasilnya tampil sebagai
// toast. Hanya ditampilkan untuk pengelola (user:manage) dan bukan untuk akun
// sendiri.
//
// Referensi:
// - https://ui.shadcn.com/docs/components/alert-dialog
// - node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md
//   (bagian "Event Handlers")

"use client";

import type { ReactNode } from "react";
import { ActionDialog } from "@/components/action-dialog";
import { resetUserPassword, setUserActive } from "../actions";
import type { UserDetail } from "../queries";

export function UserAccountActions({ user }: { user: UserDetail }) {
  return (
    <div className="flex flex-col gap-4">
      <ActionRow
        title="Reset password"
        description={
          user.isActive
            ? "Kirim password sementara baru ke email pengguna. Pengguna akan keluar dari semua perangkat."
            : "Aktifkan akun terlebih dahulu untuk me-reset password."
        }
      >
        <ActionDialog
          label="Reset password"
          variant="outline"
          disabled={!user.isActive}
          title={`Reset password ${user.fullName}?`}
          description={`Password lama tidak berlaku lagi. Password sementara dikirim ke ${user.email}.`}
          confirmLabel="Reset password"
          successMessage={`Password sementara baru sudah dikirim ke ${user.email}.`}
          onConfirm={() => resetUserPassword(user.id)}
        />
      </ActionRow>

      <ActionRow
        title={user.isActive ? "Nonaktifkan akun" : "Aktifkan akun"}
        description={
          user.isActive
            ? "Pengguna tidak bisa login, dan sesi yang sedang berjalan langsung berhenti. Data & riwayatnya tetap tersimpan."
            : "Pengguna bisa login kembali dengan password terakhirnya."
        }
      >
        <ActionDialog
          label={user.isActive ? "Nonaktifkan" : "Aktifkan"}
          variant={user.isActive ? "destructive" : "outline"}
          title={user.isActive ? `Nonaktifkan ${user.fullName}?` : `Aktifkan ${user.fullName}?`}
          description={
            user.isActive
              ? "Pengguna langsung tidak bisa memakai aplikasi. Anda bisa mengaktifkannya kembali kapan saja."
              : "Pengguna bisa login kembali."
          }
          confirmLabel={user.isActive ? "Nonaktifkan" : "Aktifkan"}
          successMessage={user.isActive ? "Akun dinonaktifkan." : "Akun diaktifkan kembali."}
          onConfirm={() => setUserActive(user.id, !user.isActive)}
        />
      </ActionRow>
    </div>
  );
}

function ActionRow({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex shrink-0 justify-end">{children}</div>
    </div>
  );
}
