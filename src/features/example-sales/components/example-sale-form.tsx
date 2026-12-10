// Form penjualan dengan baris barang: tambah (tanpa `sale`) dan ubah draf (dengan `sale`).
//
// - Baris barang disimpan di state lalu dikirim sebagai satu isian JSON `items`.
// - Memilih barang mengisi harganya otomatis (tetap bisa diubah).
// - Subtotal & total di sini hanya tampilan; server menghitung ulang (service.ts).
// - "Simpan draf" = submit biasa. "Finalkan" memeriksa isian dulu, lalu meminta konfirmasi.
//   Dialognya di luar <form> supaya klik di dalamnya tidak ikut men-submit form.

"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { DatePicker } from "@/components/date-picker";
import { ButtonCancel, ButtonFinalize, ButtonSaveDraft, FormActions } from "@/components/form-buttons";
import { NumberInput } from "@/components/number-input";
import { RupiahInput } from "@/components/rupiah-input";
import { SearchSelect } from "@/components/search-select";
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
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { saveExampleSale } from "../actions";
import { MAX_SALE_ITEMS } from "../constants";
import type { ExampleSaleDetail, SaleItemOption } from "../queries";
import { lineSubtotal, saleTotal } from "../service";

type Line = { key: number; exampleId: string; quantity: number | null; unitPrice: number | null };

const emptyLine = (key: number): Line => ({ key, exampleId: "", quantity: 1, unitPrice: null });

// Judul kolom isian wajib (layar lebar): tanda * merah seperti label isian wajib lain, dan ikut
// merah bila ada isian di kolom itu yang belum benar (Field data-invalid + data-col).
const REQUIRED_MARK = "after:ml-0.5 after:text-destructive after:content-['*']";
const COLUMN_INVALID = {
  item: "group-has-[[data-col=item][data-invalid=true]]/lines:text-destructive",
  quantity: "group-has-[[data-col=quantity][data-invalid=true]]/lines:text-destructive",
  price: "group-has-[[data-col=price][data-invalid=true]]/lines:text-destructive",
};

// Kolom di layar lebar: barang | jumlah | harga | subtotal | hapus.
const LINE_GRID = "md:grid-cols-[minmax(0,1fr)_6rem_10rem_8rem_2rem]";

export function ExampleSaleForm({
  sale,
  itemOptions,
  today,
}: {
  sale?: ExampleSaleDetail;
  itemOptions: SaleItemOption[];
  today: string; // tanggal bawaan, menurut zona waktu perusahaan
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const baseId = useId();
  const [lines, setLines] = useState<Line[]>(
    () =>
      sale?.items.map(({ exampleId, quantity, unitPrice }, key) => ({ key, exampleId, quantity, unitPrice })) ?? [
        emptyLine(0),
      ],
  );
  const nextKey = useRef(lines.length);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const fieldError = (name: string) => fieldErrors[name]?.[0];
  const total = saleTotal(lines);

  function updateLine(key: number, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function selectItem(key: number, exampleId: string) {
    const option = itemOptions.find((item) => item.value === exampleId);
    updateLine(key, { exampleId, ...(option && { unitPrice: option.price }) });
  }

  // Baris baru langsung siap diketik.
  function addLine() {
    const key = nextKey.current++;
    flushSync(() => setLines((current) => [...current, emptyLine(key)]));
    document.getElementById(`${baseId}-item-${key}`)?.focus();
  }

  function save(intent: "DRAFT" | "FINAL") {
    if (!formRef.current) return;
    const formData = new FormData(formRef.current);
    formData.set("intent", intent);
    formData.set(
      "items",
      JSON.stringify(lines.map(({ exampleId, quantity, unitPrice }) => ({ exampleId, quantity, unitPrice }))),
    );
    startTransition(async () => {
      const result = await saveExampleSale(formData);
      setConfirming(false);
      setFieldErrors(result.success ? {} : (result.fieldErrors ?? {}));
      if (!result.success) {
        notify.error(result.message);
        return;
      }
      const { id, number } = result.data;
      notify.success(number ? `Penjualan difinalkan dengan nomor ${number}.` : "Draf disimpan.");
      if (!sale) {
        router.push(number ? `/example-sales/${id}` : "/example-sales");
      }
    });
  }

  return (
    <>
      <form
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          save("DRAFT");
        }}
      >
        {sale && <input type="hidden" name="id" value={sale.id} />}
        {/* HP satu kolom; tablet & desktop dua kolom, urutan Tab kiri → kanan → baris berikutnya. */}
        <FieldGroup className="sm:grid sm:grid-cols-2 sm:items-start">
          <Field data-invalid={!!fieldError("saleDate")}>
            <FieldLabel htmlFor="saleDate">Tanggal</FieldLabel>
            <DatePicker
              id="saleDate"
              name="saleDate"
              defaultValue={sale?.saleDate ?? today}
              required
              aria-invalid={!!fieldError("saleDate")}
            />
            <FieldError>{fieldError("saleDate")}</FieldError>
          </Field>
          <TextField
            name="customerName"
            label="Pelanggan"
            defaultValue={sale?.customerName ?? ""}
            maxLength={100}
            autoComplete="off"
            required
            error={fieldError("customerName")}
          />

          <section className="group/lines flex flex-col gap-3 sm:col-span-2" aria-label="Barang">
            {/* HP: tiap baris berupa kartu berlabel. Layar lebar: kolom sejajar seperti tabel. */}
            <div className={cn("hidden gap-3 text-sm font-medium md:grid", LINE_GRID)} aria-hidden>
              <span className={cn(REQUIRED_MARK, COLUMN_INVALID.item)}>Barang</span>
              <span className={cn(REQUIRED_MARK, COLUMN_INVALID.quantity)}>Jumlah</span>
              <span className={cn(REQUIRED_MARK, COLUMN_INVALID.price)}>Harga</span>
              <span className="text-right">Subtotal</span>
            </div>
            {lines.map((line, index) => {
              const id = (name: string) => `${baseId}-${name}-${line.key}`;
              return (
                <div
                  key={line.key}
                  role="group"
                  aria-label={`Baris ${index + 1}`}
                  className={cn(
                    // items-start: pesan "Wajib diisi" di bawah satu isian tidak menggeser isian lain.
                    "grid grid-cols-2 items-start gap-3 rounded-lg border p-3 md:rounded-none md:border-0 md:p-0",
                    LINE_GRID,
                  )}
                >
                  <Field data-col="item" className="col-span-2 md:col-span-1">
                    <FieldLabel htmlFor={id("item")} className="md:sr-only">
                      Barang
                    </FieldLabel>
                    <SearchSelect
                      id={id("item")}
                      options={itemOptions}
                      value={line.exampleId}
                      onValueChange={(value) => selectItem(line.key, value)}
                      placeholder="Cari barang"
                      required
                    />
                  </Field>
                  <Field data-col="quantity">
                    <FieldLabel htmlFor={id("quantity")} className="md:sr-only">
                      Jumlah
                    </FieldLabel>
                    <NumberInput
                      id={id("quantity")}
                      value={line.quantity}
                      onChange={(quantity) => updateLine(line.key, { quantity })}
                      min={1}
                      max={1_000_000}
                      thousandSeparator
                      required
                    />
                  </Field>
                  <Field data-col="price">
                    <FieldLabel htmlFor={id("price")} className="md:sr-only">
                      Harga
                    </FieldLabel>
                    <RupiahInput
                      id={id("price")}
                      value={line.unitPrice}
                      onValueChange={(unitPrice) => updateLine(line.key, { unitPrice })}
                      required
                    />
                  </Field>
                  <p className="flex h-8 items-center gap-2 text-sm tabular-nums md:justify-end">
                    <span className="text-muted-foreground md:sr-only">Subtotal</span>
                    {formatRupiah(lineSubtotal(line))}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="justify-self-end"
                    aria-label={`Hapus baris ${index + 1}`}
                    title="Hapus baris"
                    disabled={lines.length === 1}
                    onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              );
            })}
            <FieldError>{fieldError("items")}</FieldError>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <Button type="button" variant="outline" onClick={addLine} disabled={lines.length >= MAX_SALE_ITEMS}>
                <PlusIcon />
                Tambah barang
              </Button>
              <p className="ml-auto flex items-baseline gap-3">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-lg font-semibold tabular-nums">{formatRupiah(total)}</span>
              </p>
            </div>
          </section>

          <Field data-invalid={!!fieldError("notes")} className="sm:col-span-2">
            <FieldLabel htmlFor="notes">Catatan</FieldLabel>
            <Textarea
              id="notes"
              name="notes"
              defaultValue={sale?.notes ?? ""}
              maxLength={500}
              aria-invalid={!!fieldError("notes")}
            />
            <FieldError>{fieldError("notes")}</FieldError>
          </Field>

          <FormActions>
            {!sale && <ButtonCancel href="/example-sales" />}
            <ButtonSaveDraft pending={pending && !confirming} disabled={pending} />
            <ButtonFinalize
              disabled={pending}
              onClick={() => {
                if (formRef.current?.reportValidity()) setConfirming(true);
              }}
            />
          </FormActions>
        </FieldGroup>
      </form>

      <AlertDialog open={confirming} onOpenChange={(open) => !pending && setConfirming(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Finalkan penjualan {formatRupiah(total)}?</AlertDialogTitle>
            <AlertDialogDescription>
              Penjualan mendapat nomor dan tidak bisa diubah atau dihapus lagi, hanya bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
            <ButtonFinalize pending={pending} onClick={() => save("FINAL")} />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
