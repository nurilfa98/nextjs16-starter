// Tombol aksi form yang seragam di semua modul. Ubah tampilannya di sini saja.
//
// Aturan warna: ButtonCancel selalu secondary; tombol simpan (ButtonSave, ButtonSaveDraft,
// ButtonFinalize) selalu brand.
//
// Pola:
//   <FormActions>
//     <ButtonCancel href="/users" />
//     <ButtonSave pending={pending} />
//   </FormActions>
//
// Data master/pengguna cukup Batal | Simpan. Simpan draf + Finalkan hanya untuk transaksi.

import { LoaderCircleIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/utils";

type ButtonProps = Omit<ComponentProps<typeof Button>, "variant" | "children">;

type ButtonCancelProps = ButtonProps & {
  // Dengan href menjadi tautan (kembali ke daftar); tanpa href memakai onClick.
  href?: string;
  children?: ReactNode;
};

export function ButtonCancel({ href, children = "Batal", ...props }: ButtonCancelProps) {
  if (href) {
    return (
      <Button variant="secondary" nativeButton={false} render={<Link href={href} />} {...props}>
        {children}
      </Button>
    );
  }
  return (
    <Button type="button" variant="secondary" {...props}>
      {children}
    </Button>
  );
}

type SaveButtonProps = ButtonProps & {
  // true: tombol terkunci, ikon berputar, dan teks diganti pendingLabel.
  pending?: boolean;
  pendingLabel?: string;
  children?: ReactNode;
};

function SaveButton({ pending = false, pendingLabel = "Menyimpan...", disabled, children, ...props }: SaveButtonProps) {
  return (
    <Button type="submit" variant="brand" disabled={pending || disabled} {...props}>
      {pending && <LoaderCircleIcon className="animate-spin" />}
      {pending ? pendingLabel : children}
    </Button>
  );
}

export function ButtonSave({ children = "Simpan", ...props }: SaveButtonProps) {
  return <SaveButton {...props}>{children}</SaveButton>;
}

export function ButtonSaveDraft({ children = "Simpan draf", ...props }: SaveButtonProps) {
  return <SaveButton {...props}>{children}</SaveButton>;
}

// Simpan sebagai final (transaksi terkunci dan bernomor). Bawaannya type="button": biasanya
// membuka dialog konfirmasi dulu. Teks bisa diganti per modul, misal "Terbitkan" untuk faktur.
export function ButtonFinalize({ children = "Finalkan", ...props }: SaveButtonProps) {
  return (
    <SaveButton type="button" {...props}>
      {children}
    </SaveButton>
  );
}

// Baris tombol rata kanan di bawah form (dua kolom di layar lebar).
export function FormActions({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Field orientation="horizontal" className={cn("justify-end sm:col-span-2", className)}>
      {children}
    </Field>
  );
}
