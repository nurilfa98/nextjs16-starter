// [multi-tenant] Seluruh folder features/subscriptions khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// Badge status akses usaha & status tagihan. Dipakai server dan browser.

import { ToneBadge, type Tone } from "@/components/tone-badge";
import type { TenantAccessStatus } from "@/lib/subscription-access";
import {
  PAYMENT_STATUS_LABELS,
  TENANT_ACCESS_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  type PaymentStatus,
  type SubscriptionStatus,
} from "../constants";

// Gratis = biru (sedang berjalan), aktif = hijau, habis = merah.
const ACCESS_TONES: Record<TenantAccessStatus, Tone> = {
  TRIAL: "active",
  ACTIVE: "success",
  EXPIRED: "danger",
};

export function TenantAccessBadge({ status }: { status: TenantAccessStatus }) {
  return <ToneBadge tone={ACCESS_TONES[status]}>{TENANT_ACCESS_LABELS[status]}</ToneBadge>;
}

const SUBSCRIPTION_TONES: Record<SubscriptionStatus, Tone> = {
  CLAIMED: "active",
  UNDERPAID: "warning",
  ACTIVE: "success",
  REJECTED: "danger",
};

const PAYMENT_TONES: Record<PaymentStatus, Tone> = {
  PENDING: "active",
  ACCEPTED: "success",
  REJECTED: "danger",
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <ToneBadge tone={PAYMENT_TONES[status]}>{PAYMENT_STATUS_LABELS[status]}</ToneBadge>;
}

export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  return <ToneBadge tone={SUBSCRIPTION_TONES[status]}>{SUBSCRIPTION_STATUS_LABELS[status]}</ToneBadge>;
}
