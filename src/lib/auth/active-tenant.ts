// [multi-tenant] Seluruh file ini khusus mode multi tenant (docs/MULTI-TENANT.md).
//
// "Usaha aktif" untuk SUPERADMIN (admin platform).
//
// Pengguna usaha (ADMIN, USER) terikat satu usaha lewat users.tenant_id.
// Akun platform tidak terikat, tetapi boleh MASUK ke usaha mana pun untuk
// mengelolanya. Usaha yang sedang dibuka disimpan di cookie ini;
// lib/auth/dal.ts membacanya, memastikan usahanya ada (lib/auth/tenant-context.ts),
// lalu requireTenant() memakainya sebagai tenantId. Dengan begitu semua fitur
// usaha bekerja untuk akun platform tanpa kode khusus.
//
// Cookie berisi id usaha saja (tanpa tanda tangan): akun platform memang berhak
// ke semua usaha dan nilainya selalu dicocokkan ke database. Untuk pengguna
// usaha, cookie ini DIABAIKAN (lihat resolveTenantContext).
//
// Referensi: node_modules/next/dist/docs/01-app/03-api-reference/04-functions/cookies.md

import "server-only";
import { cookies } from "next/headers";
import { COOKIE_PREFIX } from "@/lib/brand";
import { env } from "@/lib/env";

const COOKIE_NAME = `${COOKIE_PREFIX}_tenant`;
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 hari

export async function readActiveTenantCookie() {
  const store = await cookies();
  const value = store.get(COOKIE_NAME)?.value;
  return value && value.length <= 36 ? value : null;
}

// Hanya boleh dipanggil dari Server Action / Route Handler (menulis cookie).
export async function setActiveTenantCookie(tenantId: string) {
  const store = await cookies();
  store.set(COOKIE_NAME, tenantId, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearActiveTenantCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}
