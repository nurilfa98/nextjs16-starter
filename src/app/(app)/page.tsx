// Halaman / (tepat setelah login): kartu sapaan (jam, tanggal, sapaan sesuai
// waktu) dan kotak menu dengan kolom pencarian. Menu yang tampil disaring sesuai
// role user (lihat nav-config.ts).
//
// Sapaan dan daftar menu butuh data user (cookie), jadi berada di dalam
// <Suspense>; judul "Menu" statis ikut diprerender.

import type { Metadata } from "next";
import { io } from "next/cache";
import { redirect } from "next/navigation"; // [multi-tenant]
import { Suspense } from "react";
import { MenuLauncher, MenuLauncherSkeleton } from "@/components/layout/menu-launcher";
import { WelcomeCard, WelcomeCardSkeleton } from "@/components/layout/welcome-card";
import { verifySession } from "@/lib/auth/dal";
import { isSuperadmin } from "@/lib/auth/roles"; // [multi-tenant]
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Menu",
};

export default function MenuPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-4 sm:pb-8">
      <Suspense fallback={<WelcomeCardSkeleton />}>
        <Greeting />
      </Suspense>
      <Suspense fallback={<MenuLauncherSkeleton />}>
        <Menu />
      </Suspense>
    </div>
  );
}

// Jam memakai zona waktu perusahaan (APP_TIMEZONE), bukan zona waktu perangkat.
// Waktu server ikut dikirim agar jam sudah terisi di HTML pertama (tanpa "--:--").
// io() wajib sebelum membaca jam: Next.js tidak boleh membekukan jam di hasil
// prerender/prefetch (node_modules/next/dist/docs/01-app/03-api-reference/04-functions/io.md).
async function Greeting() {
  const user = await verifySession();
  await io();
  return (
    <WelcomeCard name={user.fullName.split(" ")[0]} timeZone={env.APP_TIMEZONE} serverTime={new Date().getTime()} />
  );
}

async function Menu() {
  const user = await verifySession();
  // [multi-tenant:start]
  // Mode multi tenant: akun platform yang belum membuka usaha memilih usaha dulu.
  if (user.platformContext) redirect("/tenants");
  // [multi-tenant:end]
  return (
    <MenuLauncher
      role={user.role}
      locked={user.activeTenant?.access.locked === true && !isSuperadmin(user.role)} // [multi-tenant]
    />
  );
}
