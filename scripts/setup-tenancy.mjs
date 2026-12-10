// Menetapkan mode tenancy proyek. Dijalankan SEKALI saat onboarding proyek
// baru (docs/ONBOARDING.md), sebelum ada data di database:
//
//   node scripts/setup-tenancy.mjs single      → aplikasi untuk SATU perusahaan
//   node scripts/setup-tenancy.mjs multi       → aplikasi untuk banyak perusahaan (SaaS)
//   node scripts/setup-tenancy.mjs single --dry-run   → hanya menampilkan rencana
//
// Starter ini memuat kode multi tenant dan single tenant sekaligus. Kode multi
// tenant ditandai di source (aturan lengkap: docs/MULTI-TENANT.md):
//
//   // [multi-tenant:start] … // [multi-tenant:end]   blok baris
//   kode ...; // [multi-tenant]                       satu baris
//   // [single-tenant] kode ...                        alternatif mode single (komentar)
//   <!-- [multi-tenant:start] --> … <!-- [multi-tenant:end] -->   di file .md
//   [setup-tenancy:start] … [setup-tenancy:end]      dibuang di kedua mode (langkah sebelum skrip ini)
//
// single: seluruh file/folder multi tenant dihapus, baris & blok bertanda
//         dibuang, alternatif `[single-tenant]` diaktifkan, migration dibuat
//         ulang dari schema (0000_init saja), lalu file diformat Prettier.
// multi : penanda dibuang (kodenya dipertahankan), alternatif `[single-tenant]`
//         dibuang, dan TENANCY_MODE diubah ke "multi".
//
// Kedua mode menghapus skrip ini sendiri di akhir. Jalankan dari akar proyek
// dengan working tree yang bersih (git) supaya hasilnya mudah ditinjau/dibatalkan.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const mode = process.argv[2];
const dryRun = process.argv.includes("--dry-run");
const keepMigrations = process.argv.includes("--keep-migrations");

if (mode !== "single" && mode !== "multi") {
  console.error("Pakai: node scripts/setup-tenancy.mjs <single|multi> [--dry-run] [--keep-migrations]");
  process.exit(1);
}

// File & folder yang hanya ada di mode multi tenant (dihapus di mode single).
const MULTI_ONLY_PATHS = [
  "src/lib/tenancy.ts",
  "src/lib/auth/active-tenant.ts",
  "src/lib/auth/tenant-context.ts",
  "src/lib/auth/tenant-scope.ts",
  "src/lib/bank.ts",
  "src/lib/platform-settings.ts",
  "src/lib/subscription-access.ts",
  "src/features/subscriptions",
  "src/features/settings",
  "src/app/(app)/subscription",
  "src/app/(app)/billing",
  "src/app/(app)/settings",
  "src/app/api/qris",
  "src/app/api/payments",
  "src/components/layout/platform-nav.tsx",
  "src/features/tenants",
  "src/app/(app)/tenants",
  "docs/MULTI-TENANT.md",
];

// Tidak dipindai: dokumen yang MEMBICARAKAN penanda, bukan memakainya.
const SKIP_FILES = new Set(["docs/ONBOARDING.md", "docs/MULTI-TENANT.md", "scripts/setup-tenancy.mjs"]);
const SCAN_ROOTS = ["src", "docs", "database/README.md", "README.md", "CLAUDE.md"];
const SCAN_EXT = new Set([".ts", ".tsx", ".md"]);

// Blok yang hanya berguna SEBELUM skrip ini dijalankan (mis. langkah di README):
// dibuang di kedua mode.
const SETUP_START = "[setup-tenancy:start]";
const SETUP_END = "[setup-tenancy:end]";
const START = "[multi-tenant:start]";
const END = "[multi-tenant:end]";
const LINE = "[multi-tenant]";
// `// [single-tenant] kode`, `{/* [single-tenant] kode */}`, `<!-- [single-tenant] teks -->`
const SINGLE_ALT = /^(\s*)(?:\/\/|\{\/\*|<!--) \[single-tenant\] ?(.*?)(?: \*\/\}| -->)?\s*$/;
// Penanda di ujung baris kode: `kode; // [multi-tenant]`, `{x} {/* [multi-tenant] */}`.
const TRAILING_MARK = /\s*(?:\/\/ \[multi-tenant\]|\{\/\* \[multi-tenant\] \*\/\}|<!-- \[multi-tenant\] -->)\s*$/;

function* walk(path) {
  const full = join(ROOT, path);
  if (!existsSync(full)) return;
  if (statSync(full).isFile()) {
    yield path;
    return;
  }
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const child = `${path}/${entry.name}`;
    if (entry.isDirectory()) yield* walk(child);
    else yield child;
  }
}

function extensionOf(path) {
  const dot = path.lastIndexOf(".");
  return dot === -1 ? "" : path.slice(dot);
}

// Mengembalikan teks baru, atau null bila tidak ada penanda sama sekali.
function transform(path, text) {
  const lines = text.split("\n");
  const out = [];
  let inBlock = false;
  let inSetup = false;
  let touched = false;

  for (const [index, line] of lines.entries()) {
    const where = `${path}:${index + 1}`;
    if (line.includes(SETUP_START)) {
      inSetup = true;
      touched = true;
      continue;
    }
    if (line.includes(SETUP_END)) {
      if (!inSetup) throw new Error(`${where}: [setup-tenancy:end] tanpa [setup-tenancy:start]`);
      inSetup = false;
      continue;
    }
    if (inSetup) continue;
    if (line.includes(START)) {
      if (inBlock) throw new Error(`${where}: blok [multi-tenant:start] bersarang`);
      inBlock = true;
      touched = true;
      continue;
    }
    if (line.includes(END)) {
      if (!inBlock) throw new Error(`${where}: [multi-tenant:end] tanpa [multi-tenant:start]`);
      inBlock = false;
      continue;
    }
    if (inBlock) {
      if (mode === "multi") out.push(line);
      continue;
    }

    const alt = SINGLE_ALT.exec(line);
    if (alt) {
      touched = true;
      if (mode === "single") out.push(`${alt[1]}${alt[2]}`);
      continue;
    }

    if (line.includes(LINE)) {
      touched = true;
      if (mode === "single") continue;
      // multi: komentar murni (judul file, "// [multi-tenant] teks") dibuang; penanda
      // di ujung baris kode dilepas dari kodenya.
      if (/^\s*(\/\/|\{\/\*|<!--)/.test(line)) continue;
      out.push(line.replace(TRAILING_MARK, ""));
      continue;
    }

    out.push(line);
  }

  if (inBlock || inSetup) throw new Error(`${path}: blok penanda tidak ditutup`);
  return touched ? out.join("\n") : null;
}

// ---------------------------------------------------------------------------
// Fase 1: hitung semua perubahan (belum menulis apa pun)
// ---------------------------------------------------------------------------

const changes = [];
for (const root of SCAN_ROOTS) {
  for (const path of walk(root)) {
    if (!SCAN_EXT.has(extensionOf(path)) || SKIP_FILES.has(path)) continue;
    // File yang akan dihapus tidak perlu diubah.
    if (mode === "single" && MULTI_ONLY_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) continue;
    const text = readFileSync(join(ROOT, path), "utf8");
    const next = transform(path, text);
    if (next !== null) changes.push({ path, next });
  }
}

if (mode === "multi") {
  const tenancy = "src/lib/tenancy.ts";
  const text = readFileSync(join(ROOT, tenancy), "utf8");
  if (!/TENANCY_MODE = "(single|multi)" as TenancyMode/.test(text))
    throw new Error(`${tenancy}: TENANCY_MODE tidak ditemukan`);
  const next = text.replace('"single" as TenancyMode', '"multi" as TenancyMode');
  changes.push({ path: tenancy, next });
}

// Tool yang dibutuhkan fase 2 dicek SEKARANG, supaya kegagalan tidak terjadi
// setengah jalan setelah file diubah/dihapus (jalankan `pnpm install` bila belum ada).
const PRETTIER = join(ROOT, "node_modules/prettier/bin/prettier.cjs");
const DRIZZLE_KIT = join(ROOT, "node_modules/drizzle-kit/bin.cjs");
for (const tool of [PRETTIER, ...(mode === "single" && !keepMigrations ? [DRIZZLE_KIT] : [])]) {
  if (!existsSync(tool)) throw new Error(`${tool} tidak ditemukan. Jalankan \`pnpm install\` dulu.`);
}

const deletions = mode === "single" ? MULTI_ONLY_PATHS.filter((p) => existsSync(join(ROOT, p))) : [];

console.log(`Mode: ${mode}${dryRun ? " (dry run)" : ""}`);
for (const path of deletions) console.log(`  hapus   ${path}`);
for (const { path } of changes) console.log(`  ubah    ${path}`);
if (mode === "single" && !keepMigrations) console.log("  buat ulang database/migrations (0000_init dari schema)");
console.log("  hapus   scripts/setup-tenancy.mjs");
if (dryRun) process.exit(0);

// ---------------------------------------------------------------------------
// Fase 2: tulis
// ---------------------------------------------------------------------------

for (const { path, next } of changes) writeFileSync(join(ROOT, path), next);
for (const path of deletions) rmSync(join(ROOT, path), { recursive: true, force: true });

if (mode === "single" && !keepMigrations) {
  rmSync(join(ROOT, "database/migrations"), { recursive: true, force: true });
  runTool(DRIZZLE_KIT, ["generate", "--name=init"]);
}

const formatted = changes.map(({ path }) => path).filter((path) => /\.(ts|tsx)$/.test(path));
if (formatted.length > 0) runTool(PRETTIER, ["--write", ...formatted]);

rmSync(fileURLToPath(import.meta.url), { force: true });

console.log("\nSelesai. Berikutnya:");
console.log("  1. pnpm typecheck && pnpm lint");
console.log("  2. Tinjau hasilnya: git diff --stat");
if (mode === "single") {
  console.log("  3. Teks UI/README yang masih menyebut 'usaha' atau 'multi tenant' disesuaikan manual.");
}

// Menjalankan CLI dari node_modules langsung lewat node (tanpa shell), supaya path
// berisi tanda kurung seperti "src/app/(app)/..." tidak rusak di Windows.
function runTool(bin, args) {
  execFileSync(process.execPath, [bin, ...args], { cwd: ROOT, stdio: "inherit" });
}
