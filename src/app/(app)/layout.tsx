// Layout untuk SEMUA halaman setelah login (route group "(app)").
// Setiap page.tsx di dalam folder (app)/ otomatis memakai header ini, sehingga
// page fitur cukup berisi UI khusus halamannya saja.
//
//   ┌──────────────────────────────────────────────┐
//   │  Header (logo, breadcrumb, lonceng, user)    │
//   ├──────────────────────────────────────────────┤
//   │      ┌──────────────────────────────┐        │
//   │      │ {children} = page.tsx        │        │
//   │      └──────────────────────────────┘        │
//   └──────────────────────────────────────────────┘
//                                        [tombol menu mengambang]
//
// Tidak ada sidebar: menu tampil sebagai kotak ikon di halaman / (MenuLauncher),
// dan tombol mengambang (MenuFab) membawa user kembali ke sana dari halaman mana
// pun. Konten dibatasi container (max-w-6xl) agar berada di tengah layar lebar.
//
// Kenapa bagian user dan lonceng dibungkus <Suspense>?
// Dengan cacheComponents: true, komponen yang membaca cookie wajib berada di
// dalam <Suspense>. Hasilnya, kerangka (logo, header, konten) tampil instan
// dan hanya avatar & lonceng yang menyusul.
//
// Catatan keamanan: layout TIDAK dirender ulang saat pindah halaman, jadi
// pengecekan di layout tidak cukup untuk melindungi data. Setiap page/action
// yang mengambil atau mengubah data tetap wajib memanggil verifySession()
// atau requirePermission().
//
// Referensi:
// - node_modules/next/dist/docs/01-app/01-getting-started/02-project-structure.md (Route groups)
// - node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md (Step 2)
// - node_modules/next/dist/docs/01-app/02-guides/authentication.md (bagian "Layouts and auth checks")

import { Suspense } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { MenuFab } from "@/components/layout/menu-fab";
import { PlatformNav } from "@/components/layout/platform-nav"; // [multi-tenant]
import { UserMenu, UserMenuSkeleton } from "@/features/auth/components/user-menu";
import { ActiveTenantBar } from "@/features/tenants/components/active-tenant-bar"; // [multi-tenant]
import { ActiveTenantIndicator } from "@/features/tenants/components/active-tenant-indicator"; // [multi-tenant]
import { SubscriptionBanner } from "@/features/subscriptions/components/subscription-banner"; // [multi-tenant]
import { countPendingSubscriptions } from "@/features/subscriptions/queries"; // [multi-tenant]
import { countNewErrorGroups } from "@/features/error-logs/queries"; // [multi-tenant]
import { NotificationBell, NotificationBellSkeleton } from "@/features/notifications/components/notification-bell";
import { verifySession } from "@/lib/auth/dal";
import { isSuperadmin } from "@/lib/auth/roles"; // [multi-tenant]

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader
        // [multi-tenant:start]
        tenantIndicator={
          <Suspense>
            <HeaderTenantIndicator />
          </Suspense>
        }
        // [multi-tenant:end]
        bell={
          <Suspense fallback={<NotificationBellSkeleton />}>
            <NotificationBell />
          </Suspense>
        }
        userMenu={
          <Suspense fallback={<UserMenuSkeleton />}>
            <HeaderUserMenu />
          </Suspense>
        }
      />
      {/* [multi-tenant:start] */}
      <Suspense>
        <HeaderTenantBar />
      </Suspense>
      {/* [multi-tenant:end] */}
      {/* pb-24: ruang di bawah konten agar tidak tertutup tombol menu mengambang; di HP lebih
          tinggi bila ada tombol "+" mengambang (AddButton) di atasnya. */}
      <main className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col gap-4 px-4 pt-6 pb-24 max-sm:has-data-[slot=add-fab]:pb-40">
        {/* [multi-tenant:start] */}
        <Suspense>
          <PlatformTabs />
        </Suspense>
        <Suspense>
          <HeaderSubscriptionBanner />
        </Suspense>
        {/* [multi-tenant:end] */}
        {children}
      </main>
      <Suspense>
        <MenuFab />
      </Suspense>
    </div>
  );
}

// Kalau session tidak valid (misal user dinonaktifkan), user diarahkan ke /login.
async function HeaderUserMenu() {
  const user = await verifySession();
  return <UserMenu user={{ fullName: user.fullName, email: user.email, role: user.role }} />;
}

// [multi-tenant:start]
// Mode multi tenant: nama usaha di header (pengguna usaha), pita "Melihat usaha …"
// (Superadmin yang membuka usaha), dan tab platform (Superadmin, di halaman
// platform). Semuanya memanggil verifySession(), tetapi query ke database tetap
// sekali per request berkat 'use cache: private' di DAL.
async function HeaderTenantIndicator() {
  const user = await verifySession();
  return <ActiveTenantIndicator user={user} />;
}

async function HeaderTenantBar() {
  const user = await verifySession();
  return <ActiveTenantBar user={user} />;
}

async function PlatformTabs() {
  const user = await verifySession();
  if (!isSuperadmin(user.role)) return null;
  // Lencana tab Tagihan & Error Log; gagal menghitung tidak boleh merusak tab.
  const [pending, newErrors] = await Promise.all([
    countPendingSubscriptions().catch(() => 0),
    countNewErrorGroups().catch(() => 0),
  ]);
  return <PlatformNav pending={pending} newErrors={newErrors} />;
}

// Spanduk pengingat langganan untuk admin usaha (H-7, terkunci).
async function HeaderSubscriptionBanner() {
  const user = await verifySession();
  return <SubscriptionBanner user={user} />;
}
// [multi-tenant:end]
