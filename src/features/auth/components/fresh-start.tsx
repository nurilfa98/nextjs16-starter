// Memastikan halaman login selalu berawal dari memori browser yang bersih.
//
// Next.js menyimpan halaman yang pernah dibuka (cache router dan halaman
// tersembunyi <Activity>) di memori browser. Logout lewat tombol sudah memuat ulang
// penuh (use-logout.ts), tetapi sesi yang berakhir sendiri (kedaluwarsa, dikeluarkan
// dari perangkat lain, usaha/akun dinonaktifkan) hanya memindahkan user ke /login
// secara "lunak", jadi memori itu masih berisi halaman akun sebelumnya. Bila orang
// lain lalu login di tab yang sama, halaman lama itu bisa muncul lagi.
//
// Solusinya: bila /login tidak dimuat sebagai dokumen baru (artinya dicapai lewat
// navigasi lunak), muat ulang sekali. Setelah muat ulang dokumen = /login, jadi tidak
// ada perulangan.
//
// Referensi: https://developer.mozilla.org/en-US/docs/Web/API/PerformanceNavigationTiming

"use client";

import { useEffect } from "react";

export function FreshStart() {
  useEffect(() => {
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    if (entry && new URL(entry.name).pathname !== window.location.pathname) {
      window.location.reload();
    }
  }, []);

  return null;
}
