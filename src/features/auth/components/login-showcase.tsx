// Bagian halaman login versi PC (mulai layar lg, ≥1024px). Di HP keduanya
// disembunyikan, jadi yang terlihat hanya form login.
// - LoginBackdrop: hiasan latar seluruh layar (pola grid + cahaya) dan copyright di bawah.
// - LoginShowcase: logo besar, nama produk, tagline, dan ringkasan fitur di kiri kartu form.
//
// Latar navy-nya dipasang di halaman (page.tsx). Warnanya mengikuti latar logo
// (logo-mark.tsx); sesuaikan bila logo diganti.

import { ClipboardListIcon, FileClockIcon, ShieldCheckIcon, SmartphoneIcon, type LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/layout/logo-mark";
import { COMPANY_NAME, COPYRIGHT_YEAR, PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/brand";
import { APP_VERSION_LABEL } from "@/lib/version";

// Ganti per proyek: 3-4 manfaat utama aplikasi bagi klien (judul pendek + satu kalimat).
const FEATURES: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: ClipboardListIcon,
    title: "Data rapi di satu tempat",
    description: "Catat, cari, dan saring data harian tanpa tumpukan buku dan Excel.",
  },
  {
    icon: SmartphoneIcon,
    title: "Nyaman dari HP",
    description: "Bisa dipasang ke layar utama HP seperti aplikasi biasa.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Akses sesuai peran",
    description: "Setiap pengguna hanya melihat menu yang menjadi tugasnya.",
  },
  {
    icon: FileClockIcon,
    title: "Riwayat perubahan",
    description: "Siapa mengubah apa dan kapan tercatat otomatis.",
  },
];

export function LoginBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden lg:block">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.07)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)] bg-size-[48px_48px]"
      />
      <div aria-hidden="true" className="absolute -top-40 -left-40 size-[32rem] rounded-full bg-navy-400/30 blur-3xl" />
      <div
        aria-hidden="true"
        className="absolute -right-32 -bottom-32 size-[32rem] rounded-full bg-brand-accent/20 blur-3xl"
      />

      <p className="absolute inset-x-0 bottom-6 mx-auto max-w-6xl px-12 text-xs text-navy-200/70">
        © {COPYRIGHT_YEAR} {COMPANY_NAME}. {APP_VERSION_LABEL}
      </p>
    </div>
  );
}

export function LoginShowcase() {
  return (
    <section className="hidden max-w-lg flex-col gap-12 text-white lg:flex">
      <div>
        <LogoMark className="size-16 rounded-[22%] shadow-2xl ring-1 shadow-navy-950/50 ring-white/20 xl:size-20" />
        <h1 className="mt-6 text-5xl font-bold tracking-tight xl:text-6xl">{PRODUCT_NAME}</h1>
        <p className="mt-3 text-lg font-medium text-brand-accent">{PRODUCT_TAGLINE}</p>
      </div>

      <ul className="grid gap-6">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <li key={title} className="flex gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-brand-accent ring-1 ring-white/15 backdrop-blur-sm">
              <Icon className="size-5" />
            </span>
            <div className="grid gap-0.5">
              <span className="font-semibold">{title}</span>
              <span className="text-sm text-navy-100/75">{description}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
