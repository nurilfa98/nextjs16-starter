// Badge status penjualan, dipakai di daftar dan halaman detail. Tanpa "use client".

import { ToneBadge } from "@/components/tone-badge";
import { EXAMPLE_SALE_STATUS_LABELS, EXAMPLE_SALE_STATUS_TONES, type ExampleSaleStatus } from "../constants";

export function ExampleSaleStatusBadge({ status }: { status: ExampleSaleStatus }) {
  return <ToneBadge tone={EXAMPLE_SALE_STATUS_TONES[status]}>{EXAMPLE_SALE_STATUS_LABELS[status]}</ToneBadge>;
}
