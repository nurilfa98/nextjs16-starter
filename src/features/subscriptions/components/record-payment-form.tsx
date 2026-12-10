// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// "Catat pembayaran langsung" di halaman detail usaha (admin platform): dipakai saat
// admin usaha membayar tunai/transfer saat kunjungan. Pilih periode (harga usaha ini)
// + catatan opsional → langsung lunas, masa aktif diperpanjang.
//
// Tindakan ini tidak bisa dibatalkan (tidak ada tombol batalkan tagihan), jadi dijaga
// berlapis agar tidak salah klik:
// 1. Bagian ini tertutup secara default; baru tampil setelah dibuka.
// 2. Tombol simpan berwarna hijau (uang masuk, langsung lunas) dan tidak langsung
//    menyimpan, melainkan membuka dialog konfirmasi yang merangkum usaha, paket,
//    nominal, dan catatan.
// 3. Dialog tetap terbuka (dengan spinner) selama Server Action berjalan.

"use client";

import { ChevronDownIcon, LoaderCircleIcon, ReceiptIcon } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { TextField } from "@/components/text-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useActionResult } from "@/hooks/use-action-result";
import { formatRupiah } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { recordSubscriptionForTenant } from "../actions";
import { PLAN_LABELS } from "../constants";
import type { PlanPrice } from "../queries";

// Hijau = uang masuk & langsung lunas. Dipakai tombol simpan dan tombol konfirmasi.
const PAID_BUTTON = "bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-600/40";

export function RecordPaymentForm({
  tenantId,
  tenantName,
  plans,
  hasOpenInvoice,
}: {
  tenantId: string;
  tenantName: string;
  plans: PlanPrice[];
  hasOpenInvoice: boolean;
}) {
  const [state, formAction, pending] = useActionState(recordSubscriptionForTenant, undefined);
  const sellable = plans.filter((plan) => plan.price > 0);
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [months, setMonths] = useState(String(sellable[0]?.months ?? ""));
  const [note, setNote] = useState("");
  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  const items = sellable.map((plan) => ({
    value: String(plan.months),
    label: `${PLAN_LABELS[plan.months]} · ${formatRupiah(plan.price)}${plan.custom ? " (khusus)" : ""}`,
  }));
  const chosen = sellable.find((plan) => String(plan.months) === months);

  useActionResult(state, (result) => {
    // Dialog ditutup di semua hasil: error isian tampil di bawah isian; error umum
    // tampil sebagai toast (di belakang dialog tak terbaca).
    setConfirming(false);
    if (result.success) {
      notify.success("Pembayaran dicatat, masa aktif diperpanjang.");
      setExpanded(false);
      setNote("");
    } else if (!result.fieldErrors) {
      notify.error(result.message);
    }
  });

  // Submit form hanya membuka dialog konfirmasi; penyimpanan baru terjadi di confirm().
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (chosen) setConfirming(true);
  }

  function confirm() {
    const formData = new FormData();
    formData.set("tenantId", tenantId);
    formData.set("months", months);
    formData.set("note", note);
    startTransition(() => formAction(formData));
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-controls="record-payment-panel"
        className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-medium">Catat pembayaran langsung</span>
          <span className="text-sm text-muted-foreground">
            Untuk admin usaha yang membayar tunai/transfer saat kunjungan. Langsung lunas.
          </span>
        </span>
        <ChevronDownIcon
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")}
        />
      </button>

      {expanded && (
        <div id="record-payment-panel">
          {hasOpenInvoice ? (
            <p className="text-sm text-muted-foreground">
              Masih ada tagihan usaha ini yang belum selesai; selesaikan dulu di halaman Tagihan.
            </p>
          ) : sellable.length === 0 ? (
            <p className="text-sm text-muted-foreground">Harga paket belum diatur. Isi dulu di Pengaturan.</p>
          ) : (
            <form onSubmit={handleSubmit} className="max-w-xl">
              <FieldGroup>
                <Field data-invalid={!!fieldError("months")}>
                  <FieldLabel htmlFor="record-payment-months">Paket</FieldLabel>
                  <Select value={months} onValueChange={(value) => setMonths(String(value ?? ""))} items={items}>
                    <SelectTrigger id="record-payment-months" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {items.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>{fieldError("months")}</FieldError>
                </Field>
                <TextField
                  name="record-payment-note"
                  label="Catatan"
                  placeholder="Bayar tunai saat kunjungan 29 Okt"
                  autoComplete="off"
                  maxLength={255}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  error={fieldError("note")}
                />
                <Field orientation="horizontal">
                  <Button type="submit" className={PAID_BUTTON} disabled={pending || !chosen}>
                    <ReceiptIcon />
                    Catat pembayaran (langsung lunas)
                  </Button>
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => setExpanded(false)}>
                    Tutup
                  </Button>
                </Field>
              </FieldGroup>
            </form>
          )}
        </div>
      )}

      <AlertDialog open={confirming} onOpenChange={(next) => !pending && setConfirming(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Catat pembayaran langsung lunas?</AlertDialogTitle>
            <AlertDialogDescription>
              Periksa dulu data di bawah. Setelah dicatat, tagihan langsung lunas dan masa aktif diperpanjang. Tindakan
              ini tidak bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {chosen && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg bg-muted/60 p-3 text-sm">
              <dt className="text-muted-foreground">Usaha</dt>
              <dd className="font-medium break-words">{tenantName}</dd>
              <dt className="text-muted-foreground">Paket</dt>
              <dd className="font-medium">{PLAN_LABELS[chosen.months]}</dd>
              <dt className="text-muted-foreground">Jumlah dibayar</dt>
              <dd className="font-mono font-semibold tabular-nums">{formatRupiah(chosen.price)}</dd>
              <dt className="text-muted-foreground">Catatan</dt>
              <dd className="break-words">{note.trim() || "-"}</dd>
            </dl>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
            <Button className={PAID_BUTTON} disabled={pending} onClick={confirm}>
              {pending && <LoaderCircleIcon className="animate-spin" />}
              {pending ? "Menyimpan..." : "Ya, catat lunas"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
