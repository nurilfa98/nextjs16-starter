// Membersihkan sisa "template starter" setelah onboarding selesai. Dijalankan
// SEKALI oleh Claude di langkah 9 docs/ONBOARDING.md, setelah identitas, model
// tenancy (scripts/setup-tenancy.mjs), dan warna selesai, serta setelah
// paragraf pembuka + "Konteks bisnis singkat" di CLAUDE.md ditulis ulang:
//
//   node scripts/finish-onboarding.mjs --dry-run   → hanya menampilkan rencana
//   node scripts/finish-onboarding.mjs             → menerapkan
//
// Yang dikerjakan (semuanya mekanis):
//   - Menghapus dokumen dan kode yang hanya dipakai saat onboarding:
//     docs/ONBOARDING.md dan docs/BRAND-COLORS.md.
//   - Menghapus blok `<!-- BEGIN:starter-onboarding -->` … `<!-- END:starter-onboarding -->`
//     dari CLAUDE.md (isi lainnya tidak disentuh).
//   - Membuang teks yang mengarah ke onboarding/starter di file sumber lewat penanda:
//
//       // [onboarding:start] … // [onboarding:end]     blok baris (di .md: <!-- … -->)
//       kode atau teks   // [onboarding]                satu baris dibuang (di .md: <!-- [onboarding] -->)
//       // [after-onboarding] teks pengganti            diaktifkan (awalan komentar dibuang)
//       <!-- [after-onboarding:start]                   isi di antaranya dibuka dari komentar
//       …teks pengganti, boleh banyak baris…
//       [after-onboarding:end] -->
//
// Tidak dikerjakan: menulis ulang CLAUDE.md di luar blok onboarding, README judul &
// paragraf pembuka, package.json, .env*, dan docs/MULTI-TENANT.md (urusan
// scripts/setup-tenancy.mjs). Sisa kata "starter" di tempat yang tidak bisa dibersihkan
// otomatis dicantumkan sebagai peringatan di akhir.
//
// Skrip menghapus dirinya sendiri di akhir. Jalankan dari akar proyek dengan
// working tree yang bersih (git) supaya hasilnya mudah ditinjau.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const dryRun = process.argv.includes("--dry-run");

// Berkas dan folder yang hanya berguna saat onboarding (folder dihapus beserta isinya).
const DELETE_PATHS = ["docs/ONBOARDING.md", "docs/BRAND-COLORS.md"];

// Tidak dipindai: yang akan dihapus, serta dokumen/skrip yang MEMBICARAKAN penanda, bukan memakainya.
const isDeleted = (path) => DELETE_PATHS.some((deleted) => path === deleted || path.startsWith(`${deleted}/`));
const SKIP_FILES = new Set(["scripts/setup-tenancy.mjs", "scripts/finish-onboarding.mjs"]);
const SCAN_ROOTS = ["src", "scripts", "docs", "database/README.md", "README.md", "CLAUDE.md"];
const SCAN_EXT = new Set([".ts", ".tsx", ".mjs", ".md"]);

const START = "[onboarding:start]";
const END = "[onboarding:end]";
const LINE = "[onboarding]";
const ALT_START = "[after-onboarding:start]";
const ALT_END = "[after-onboarding:end]";
// `// [after-onboarding] teks`, `{/* [after-onboarding] teks */}`, `<!-- [after-onboarding] teks -->`
const ALT_LINE = /^(\s*)(?:\/\/|\{\/\*|<!--) \[after-onboarding\] ?(.*?)(?: \*\/\}| -->)?\s*$/;

const CLAUDE_BEGIN = "<!-- BEGIN:starter-onboarding -->";
const CLAUDE_END = "<!-- END:starter-onboarding -->";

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

// Blok onboarding di CLAUDE.md (beserta satu baris kosong sesudahnya).
function stripClaudeBlock(text) {
  const lines = text.split("\n");
  const begin = lines.findIndex((line) => line.includes(CLAUDE_BEGIN));
  const end = lines.findIndex((line) => line.includes(CLAUDE_END));
  if (begin === -1 && end === -1) return text;
  if (begin === -1 || end === -1 || end < begin)
    throw new Error("CLAUDE.md: penanda blok starter-onboarding tidak berpasangan");
  const tail = lines[end + 1] === "" ? end + 2 : end + 1;
  return [...lines.slice(0, begin), ...lines.slice(tail)].join("\n");
}

// Mengembalikan teks baru, atau null bila tidak ada penanda sama sekali.
function transform(path, text) {
  const lines = text.split("\n");
  const out = [];
  let inBlock = false;
  let inAlt = false;
  let touched = false;

  for (const [index, line] of lines.entries()) {
    const where = `${path}:${index + 1}`;
    if (line.includes(START)) {
      if (inBlock || inAlt) throw new Error(`${where}: blok [onboarding:start] bersarang`);
      inBlock = true;
      touched = true;
      continue;
    }
    if (line.includes(END)) {
      if (!inBlock) throw new Error(`${where}: [onboarding:end] tanpa [onboarding:start]`);
      inBlock = false;
      continue;
    }
    if (inBlock) continue;

    if (line.includes(ALT_START)) {
      if (inAlt) throw new Error(`${where}: blok [after-onboarding:start] bersarang`);
      inAlt = true;
      touched = true;
      continue;
    }
    if (line.includes(ALT_END)) {
      if (!inAlt) throw new Error(`${where}: [after-onboarding:end] tanpa [after-onboarding:start]`);
      inAlt = false;
      continue;
    }
    if (inAlt) {
      out.push(line);
      continue;
    }

    const alt = ALT_LINE.exec(line);
    if (alt) {
      touched = true;
      out.push(`${alt[1]}${alt[2]}`);
      continue;
    }
    if (line.includes(LINE)) {
      touched = true;
      continue;
    }
    out.push(line);
  }

  if (inBlock || inAlt) throw new Error(`${path}: blok penanda tidak ditutup`);
  return touched ? out.join("\n") : null;
}

// ---------------------------------------------------------------------------
// Fase 1: hitung semua perubahan (belum menulis apa pun)
// ---------------------------------------------------------------------------

const PRETTIER = join(ROOT, "node_modules/prettier/bin/prettier.cjs");
if (!existsSync(PRETTIER)) throw new Error(`${PRETTIER} tidak ditemukan. Jalankan \`pnpm install\` dulu.`);

const changes = [];
for (const root of SCAN_ROOTS) {
  for (const path of walk(root)) {
    if (!SCAN_EXT.has(extensionOf(path)) || SKIP_FILES.has(path) || isDeleted(path)) continue;
    let text = readFileSync(join(ROOT, path), "utf8");
    let next = transform(path, text);
    if (path === "CLAUDE.md") {
      const stripped = stripClaudeBlock(next ?? text);
      if (stripped !== (next ?? text)) next = stripped;
    }
    if (next !== null && next !== text) changes.push({ path, next });
  }
}

const deletions = DELETE_PATHS.filter((p) => existsSync(join(ROOT, p)));

console.log(`Selesaikan onboarding${dryRun ? " (dry run)" : ""}`);
for (const path of deletions) console.log(`  hapus   ${path}`);
for (const { path } of changes) console.log(`  ubah    ${path}`);
console.log("  hapus   scripts/finish-onboarding.mjs");
if (dryRun) process.exit(0);

// ---------------------------------------------------------------------------
// Fase 2: tulis
// ---------------------------------------------------------------------------

for (const { path, next } of changes) writeFileSync(join(ROOT, path), next);
for (const path of deletions) rmSync(join(ROOT, path), { recursive: true, force: true });

const formatted = changes.map(({ path }) => path).filter((path) => /\.(ts|tsx|mjs)$/.test(path));
if (formatted.length > 0)
  execFileSync(process.execPath, [PRETTIER, "--write", ...formatted], { cwd: ROOT, stdio: "inherit" });

rmSync(fileURLToPath(import.meta.url), { force: true });

// ---------------------------------------------------------------------------
// Peringatan: sisa yang tidak bisa dibersihkan otomatis
// ---------------------------------------------------------------------------

const warnings = [];
const claude = existsSync(join(ROOT, "CLAUDE.md")) ? readFileSync(join(ROOT, "CLAUDE.md"), "utf8") : "";
if (/starter/i.test(claude))
  warnings.push('CLAUDE.md masih menyebut "starter": tulis ulang paragraf pembuka (ONBOARDING langkah 9a).');
const readme = existsSync(join(ROOT, "README.md")) ? readFileSync(join(ROOT, "README.md"), "utf8") : "";
if (/starter/i.test(readme.split("\n").slice(0, 10).join("\n")))
  warnings.push('README.md: judul/paragraf pembuka masih menyebut "starter".');
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
if (/starter/i.test(pkg.name)) warnings.push(`package.json: name masih "${pkg.name}".`);
if (existsSync(join(ROOT, "scripts/setup-tenancy.mjs"))) {
  warnings.push("scripts/setup-tenancy.mjs masih ada: model tenancy belum ditetapkan (single/multi).");
}

console.log("\nSelesai. Berikutnya: pnpm typecheck && pnpm lint, lalu tinjau git diff --stat.");
for (const warning of warnings) console.log(`PERINGATAN: ${warning}`);
