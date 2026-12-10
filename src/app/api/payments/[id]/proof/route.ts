// [multi-tenant] Route ini khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// GET /api/payments/[id]/proof: bukti transfer satu pembayaran. Boleh dibuka oleh
// admin platform (subscription:manage) dan oleh admin usaha pemilik pembayaran itu
// (usaha terkunci pun boleh, agar ia bisa melihat bukti yang ia kirim). Pengguna
// usaha lain, atau usaha lain, mendapat "tidak ditemukan".
// File privat di lib/storage.ts: R2 → presigned URL, lokal → isi file. Bukti lama
// boleh dihapus manual dari bucket; data pembayaran tetap utuh, gambarnya saja
// yang tidak tampil.

import { NextResponse } from "next/server";
import { getPaymentProof } from "@/features/subscriptions/queries";
import { getCurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { isSuperadmin } from "@/lib/auth/roles";
import { getPresignedUrl, readLocalObject } from "@/lib/storage";

const CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
};

export async function GET(_request: Request, { params }: RouteContext<"/api/payments/[id]/proof">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const proof = id.length <= 36 ? await getPaymentProof(id) : null;
  // Tidak berhak = "tidak ditemukan", agar keberadaan pembayaran usaha lain tidak bocor.
  const allowed =
    !!proof?.proofKey &&
    (can(user, "subscription:manage") ||
      (can(user, "subscription:view") && !isSuperadmin(user.role) && user.tenantId === proof.tenantId));
  if (!proof?.proofKey || !allowed) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });

  const presigned = await getPresignedUrl(proof.proofKey);
  if (presigned) return NextResponse.redirect(presigned, { headers: { "Cache-Control": "private, no-store" } });

  const body = await readLocalObject(proof.proofKey).catch(() => null);
  if (!body) return NextResponse.json({ error: "Berkas tidak ada" }, { status: 404 });
  const extension = proof.proofKey.split(".").pop() ?? "";
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": CONTENT_TYPES[extension] ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
    },
  });
}
