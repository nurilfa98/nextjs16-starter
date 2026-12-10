// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Pilihan paket di halaman Langganan: tiga kartu periode (1 bulan, 6 bulan, 1
// tahun) berisi harga, setara per bulan, dan hemat dibanding bulanan. Harga yang
// tampil adalah harga yang berlaku untuk usaha ini (harga khusus bila ada).
//
// Memilih paket TIDAK menyimpan apa pun: hanya keadaan di layar. Setelah dipilih,
// tampil panel pembayaran (nominal, rekening/QRIS, form "Saya sudah bayar"). Tagihan
// baru tercatat saat admin usaha mengirim bukti. Harga yang disimpan dihitung ulang
// di server (actions.ts quoteInvoice), bukan dari browser.

"use client";

import { ArrowLeftIcon, CheckIcon, MessageCircleIcon } from "lucide-react";
import { useState } from "react";
import { ToneBadge } from "@/components/tone-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PRODUCT_NAME } from "@/lib/brand";
import { formatRupiah } from "@/lib/format";
import { formatPhone, whatsAppLink } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { PLAN_LABELS, type PlanMonths } from "../constants";
import { monthlyEquivalent, savingsPercent } from "../pricing";
import type { PlanPrice } from "../queries";
import { ClaimPaymentForm } from "./claim-payment-form";
import { PaymentInstructions, type PaymentInfo } from "./payment-instructions";

export function PlanCards({
  plans,
  isRenewal,
  canChoose,
  payment,
  tenantName,
}: {
  plans: PlanPrice[];
  isRenewal: boolean; // sudah pernah membayar (bukan masa gratis): tombol = "Perpanjang"
  canChoose: boolean;
  payment: PaymentInfo;
  tenantName: string;
}) {
  const [selected, setSelected] = useState<PlanMonths | null>(null);
  const monthlyPrice = plans.find((plan) => plan.months === 1)?.price ?? 0;

  if (selected !== null) {
    const price = plans.find((plan) => plan.months === selected)?.price ?? 0;
    const message = `Halo admin ${PRODUCT_NAME}, saya ingin membayar langganan ${PLAN_LABELS[selected]} sebesar ${formatRupiah(price)} untuk ${tenantName}.`;
    return (
      <Card className="border-brand">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Pembayaran paket {PLAN_LABELS[selected]}</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
              <ArrowLeftIcon />
              Ganti paket
            </Button>
          </div>
          <CardDescription>
            Bayar lewat salah satu cara di bawah, lalu tekan &ldquo;Saya sudah bayar&rdquo; dan lampirkan buktinya.
            Belum ada yang tersimpan sampai bukti dikirim.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Jumlah yang dibayar</p>
            <p className="font-mono text-3xl font-semibold tabular-nums">{formatRupiah(price)}</p>
          </div>
          <PaymentInstructions payment={payment} />
          <ClaimPaymentForm months={selected} />
          {payment.adminPhone && (
            <div>
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={whatsAppLink(payment.adminPhone, message)} target="_blank" rel="noreferrer" />}
              >
                <MessageCircleIcon />
                Hubungi admin via WhatsApp ({formatPhone(payment.adminPhone)})
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {plans.map((plan) => {
        const unset = plan.price <= 0;
        const saving = savingsPercent(plan.price, plan.months, monthlyPrice);
        return (
          <Card key={plan.months} className={cn(plan.months === 12 && !unset && "border-brand")}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{PLAN_LABELS[plan.months]}</CardTitle>
                <div className="flex flex-wrap items-center gap-1.5">
                  {saving != null && <ToneBadge tone="success">Hemat {saving}%</ToneBadge>}
                  {plan.custom && <ToneBadge tone="active">Harga khusus</ToneBadge>}
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col">
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {unset ? "-" : formatRupiah(plan.price)}
              </span>
              <p className="text-xs text-muted-foreground">
                {unset
                  ? "Harga belum diatur. Hubungi admin platform."
                  : plan.months === 1
                    ? "per bulan, bayar tiap bulan"
                    : `setara ${formatRupiah(monthlyEquivalent(plan.price, plan.months))} per bulan`}
              </p>
              {/* Harga standar dicoret hanya bila harga khusus LEBIH MURAH. Kalau lebih mahal,
                  tidak ditampilkan agar admin usaha tidak membandingkan dengan harga standar. */}
              {plan.custom && plan.standardPrice > plan.price && (
                <p className="text-xs text-muted-foreground">
                  Harga standar <span className="line-through">{formatRupiah(plan.standardPrice)}</span>
                </p>
              )}
            </CardContent>
            {canChoose && (
              <CardFooter>
                <Button
                  className="w-full"
                  variant={plan.months === 12 ? "brand" : "outline"}
                  disabled={unset}
                  onClick={() => setSelected(plan.months)}
                >
                  <CheckIcon />
                  {isRenewal ? "Perpanjang" : "Pilih paket"}
                </Button>
              </CardFooter>
            )}
          </Card>
        );
      })}
    </div>
  );
}
