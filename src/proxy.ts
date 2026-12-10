// Proxy (di Next.js 15 ke bawah bernama middleware.ts) berjalan SEBELUM
// halaman dirender, untuk setiap request yang cocok dengan `matcher`.
//
// Tugasnya di sini hanya "pemeriksaan optimis": ada cookie session yang
// valid atau tidak? Kalau tidak, langsung arahkan ke /login tanpa perlu
// merender halaman. Proxy SENGAJA tidak mengakses database, karena berjalan
// di setiap request termasuk prefetch, sehingga harus cepat.
//
// Proxy BUKAN pengaman utama. Pengecekan sebenarnya (user masih aktif? role
// cocok?) tetap di lib/auth/dal.ts, dan setiap Server Action wajib memanggilnya.
//
// Referensi:
// - node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md
// - node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md
//   (bagian "Matcher", "Negative matching", "Execution order")
// - node_modules/next/dist/docs/01-app/02-guides/authentication.md
//   (bagian "Optimistic checks with Proxy")

import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";

// [multi-tenant:start]
// Meneruskan path ke Server Component lewat header `x-pathname`, supaya DAL tahu
// halaman mana yang sedang dibuka saat langganan usaha habis (lib/auth/tenant-context.ts,
// isPathAllowedWhenLocked). Header ini ditulis ulang di setiap request, jadi nilai
// kiriman browser tidak pernah dipakai.
function withPathname(request: NextRequest, pathname: string) {
  const headers = new Headers(request.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}
// [multi-tenant:end]

// Halaman yang boleh dibuka tanpa login. Selain ini, semua wajib login.
const PUBLIC_ROUTES = ["/login"];
// Awalan path publik yang tidak membawa cookie (webhook, cron, dst.). Amankan di
// route-nya sendiri: /api/cron/ memakai CRON_SECRET. Tambahkan /api/webhooks/
// di sini bila perlu.
const PUBLIC_PREFIXES = ["/api/cron/"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_ROUTES.includes(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  // Hanya membuka enkripsi cookie, tanpa query database.
  const { userId } = await getSession();

  if (!userId) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return withPathname(request, pathname); // [multi-tenant]
  // [single-tenant] return NextResponse.next();
}

// Kenapa user yang sudah login TIDAK dialihkan dari /login ke beranda?
// Cookie bisa saja masih valid padahal user sudah dinonaktifkan. DAL akan
// mengirimnya ke /login; kalau proxy mengirimnya balik ke beranda, terjadi
// redirect loop tanpa akhir. Proxy tidak bisa membedakan kasus ini karena
// tidak mengecek database.

export const config = {
  // Jalankan proxy untuk semua path KECUALI file statis & gambar.
  // Tanpa ini, CSS/JS/gambar halaman login ikut diblokir.
  // manifest.webmanifest (src/app/manifest.ts) diambil browser tanpa cookie,
  // jadi juga harus lolos agar aplikasi bisa dipasang ke layar utama HP.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
