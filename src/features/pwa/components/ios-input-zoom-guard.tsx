// Mencegah Safari iPhone/iPad memperbesar halaman sendiri saat isian disentuh. Safari
// melakukannya bila teks isian di bawah 16px; isian di aplikasi ini 14px di semua ukuran layar.
//
// Caranya: maximum-scale=1 di meta viewport. Di iOS itu hanya mematikan zoom otomatis, cubit
// untuk memperbesar tetap bisa. Sengaja TIDAK ditulis di `viewport` (app/layout.tsx): di
// Android pengaturan yang sama mematikan cubit untuk memperbesar.

"use client";

import { useEffect } from "react";
import { detectPlatform } from "../hooks/use-install-app";

const LIMIT = "maximum-scale=1";

function limitZoom() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (meta && !meta.content.includes(LIMIT)) meta.content += `, ${LIMIT}`;
}

export function IosInputZoomGuard() {
  useEffect(() => {
    if (detectPlatform() !== "ios") return;
    limitZoom();
    // Dicek lagi sebelum isian mendapat fokus, kalau-kalau meta dibuat ulang saat pindah halaman.
    document.addEventListener("touchstart", limitZoom, { passive: true });
    return () => document.removeEventListener("touchstart", limitZoom);
  }, []);

  return null;
}
