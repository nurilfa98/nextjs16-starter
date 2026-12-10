// [multi-tenant] Seluruh folder features/settings khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Rekening bank tujuan transfer langganan (Pengaturan platform): daftar rekening
// dengan garis warna khas bank, lalu form tambah tiga kolom (Nama bank, Nomor
// rekening, Atas nama). Boleh lebih dari satu atau kosong (admin usaha lalu hanya
// melihat QRIS). Menghapus meminta konfirmasi; mengubah = hapus lalu tambah lagi.

"use client";

import { LoaderCircleIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { ActionDialog } from "@/components/action-dialog";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { accountNumberPlaceholder, bankAccentClass, formatAccountNumber } from "@/lib/bank";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { addBankAccount, deleteBankAccount } from "../actions";
import type { BankAccountItem } from "../queries";

export function BankAccountsManager({ accounts }: { accounts: BankAccountItem[] }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<{ fieldErrors?: Record<string, string[]> } | null>(null);
  // Form dikosongkan setelah berhasil: key baru membuat semua isian dibuat ulang.
  const [formKey, setFormKey] = useState(0);
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  // Action dipanggil langsung di dalam transition (bukan useActionState) agar
  // form bisa di-reset setelah hasilnya diketahui.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await addBankAccount(undefined, formData);
      if (result.success) {
        notify.success("Rekening ditambahkan.");
        setError(null);
        setFormKey((key) => key + 1);
      } else {
        setError(result);
        if (!result.fieldErrors) notify.error(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {accounts.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Belum ada rekening. Admin usaha hanya melihat QRIS (bila ada).
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {accounts.map((account) => (
            <li key={account.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              {/* Garis kiri & nama bank memakai warna khas bank (lib/bank.ts). */}
              <div className={cn("min-w-0 border-l-4 pl-3", bankAccentClass(account.bankName))}>
                <p className="font-semibold">{account.bankName}</p>
                <p className="font-mono text-base text-foreground tabular-nums">
                  {formatAccountNumber(account.bankName, account.accountNumber)}
                </p>
                <p className="truncate text-muted-foreground">a.n. {account.accountName}</p>
              </div>
              <ActionDialog
                label={`Hapus rekening ${account.bankName}`}
                icon={<Trash2Icon />}
                variant="ghost"
                title="Hapus rekening ini?"
                description={`${account.bankName} ${formatAccountNumber(account.bankName, account.accountNumber)} a.n. ${account.accountName} tidak lagi tampil ke admin usaha.`}
                confirmLabel="Hapus"
                successMessage="Rekening dihapus."
                onConfirm={() => deleteBankAccount(account.id)}
              />
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit}>
        <FieldGroup>
          <div key={formKey} className="grid gap-4 sm:grid-cols-3">
            <BankAccountFields bankNameError={fieldError("bankName")} accountError={fieldError("accountNumber")} />
            <TextField
              name="accountName"
              label="Atas nama"
              placeholder="PT Nama Perusahaan"
              autoComplete="off"
              required
              error={fieldError("accountName")}
            />
          </div>
          <Field orientation="horizontal">
            <Button type="submit" variant="outline" disabled={pending}>
              {pending ? <LoaderCircleIcon className="animate-spin" /> : <PlusIcon />}
              Tambah rekening
            </Button>
          </Field>
        </FieldGroup>
      </form>
    </div>
  );
}

// Pasangan isian "Nama bank" + "Nomor rekening". Nama bank disimpan di state agar
// pola strip nomor rekening (lib/bank.ts) langsung berubah saat nama bank diketik,
// misalnya BCA 123-456-7890, Mandiri 123-00-1234567-8. Server membuang semua
// karakter selain angka (schemas.ts).
function BankAccountFields({ bankNameError, accountError }: { bankNameError?: string; accountError?: string }) {
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  return (
    <>
      <Field data-invalid={!!bankNameError}>
        <FieldLabel htmlFor="bankName">Nama bank</FieldLabel>
        <Input
          id="bankName"
          name="bankName"
          placeholder="BCA"
          autoComplete="off"
          maxLength={50}
          value={bankName}
          onChange={(event) => {
            setBankName(event.target.value);
            setAccountNumber((current) => formatAccountNumber(event.target.value, current));
          }}
          aria-invalid={!!bankNameError}
          required
        />
        {!bankNameError && <FieldDescription>BCA, Mandiri, BRI, BNI, dll.</FieldDescription>}
        <FieldError>{bankNameError}</FieldError>
      </Field>
      <Field data-invalid={!!accountError}>
        <FieldLabel htmlFor="accountNumber">Nomor rekening</FieldLabel>
        <Input
          id="accountNumber"
          name="accountNumber"
          inputMode="numeric"
          autoComplete="off"
          placeholder={accountNumberPlaceholder(bankName)}
          className="tabular-nums"
          value={accountNumber}
          onChange={(event) => setAccountNumber(formatAccountNumber(bankName, event.target.value))}
          aria-invalid={!!accountError}
          required
        />
        {!accountError && <FieldDescription>Strip ditambahkan otomatis sesuai pola bank.</FieldDescription>}
        <FieldError>{accountError}</FieldError>
      </Field>
    </>
  );
}
