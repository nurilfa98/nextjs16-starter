// Menghapus modul Example dan Example Penjualan dari proyek klien, setelah modul bisnis
// yang asli menggantikan perannya sebagai acuan UI. Dijalankan SEKALI:
//
//   pnpm remove:example --acuan products,sales --dry-run   → hanya menampilkan rencana
//   pnpm remove:example --acuan products,sales             → menerapkan
//
// --acuan: satu atau lebih modul asli (nama folder di src/features) yang tampilannya sudah
// disetujui. Sebaiknya satu data master dan satu transaksi. Rujukan "Contoh acuan" di
// CLAUDE.md dipindahkan ke modul itu.
//
// Yang dikerjakan:
//   - Menghapus folder fitur, halaman, dan spesifikasi kedua modul.
//   - Membuang kode bertanda di berkas bersama (schema, permission, audit, menu) dan dokumen:
//       // [example:start] … // [example:end]     blok baris (di .md: <!-- … -->)
//       kode   // [example]                       satu baris (di .md: <!-- [example] -->)
//   - Membuat migration DROP TABLE (drizzle-kit generate). Database baru berubah saat
//     `pnpm db:migrate`; data di kedua modul ikut hilang.
//   - Menghapus skrip ini dan perintahnya di package.json.
//
// Berhenti tanpa mengubah apa pun bila kode lain masih memakai kedua modul itu. Catatan lama
// di audit log tidak dihapus. Jalankan dengan working tree git yang bersih.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");

const DELETE_PATHS = [
  "src/features/examples",
  "src/features/example-sales",
  "src/app/(app)/examples",
  "src/app/(app)/example-sales",
  "specs/examples.json",
  "scripts/remove-example.mjs",
];
const SCAN_ROOTS = ["src", "docs", "database/README.md", "README.md", "CLAUDE.md"];
const SCAN_EXT = /\.(ts|tsx|md)$/;
// Sisa pemakaian di kode: import, tabel, permission, aksi audit, atau alamat halaman.
const LEFTOVER =
  /features\/example(s|-sales)\b|\bexamples\.\w|\{[^}]*\bexamples\b[^}]*\} from|\bexampleSale(s|Items)\b|["'`]example(-sale)?:|["'`]EXAMPLE_|["'`]\/example(s|-sales)\b/;

const read = (path) => readFileSync(join(ROOT, path), "utf8");
const isDeleted = (path) => DELETE_PATHS.some((deleted) => path === deleted || path.startsWith(`${deleted}/`));

if (existsSync(join(ROOT, "scripts/setup-tenancy.mjs")))
  fail("Ini repo starter (scripts/setup-tenancy.mjs masih ada): modul Example dipertahankan sebagai acuan.");

const references = (argv[argv.indexOf("--acuan") + 1] ?? "").split(",").filter(Boolean);
if (!argv.includes("--acuan") || references.length === 0 || references[0].startsWith("--"))
  fail("Sebutkan modul asli yang menjadi acuan baru. Contoh: pnpm remove:example --acuan products,sales");
for (const name of references) {
  if (DELETE_PATHS.includes(`src/features/${name}`)) fail(`"${name}" adalah modul contoh yang akan dihapus.`);
  if (!existsSync(join(ROOT, `src/features/${name}`)) || !existsSync(join(ROOT, `src/app/(app)/${name}`)))
    fail(`Modul "${name}" tidak ditemukan di src/features dan src/app/(app).`);
}

// ---------------------------------------------------------------------------
// Susun perubahan di memori, periksa, baru tulis
// ---------------------------------------------------------------------------

const edits = new Map();
const leftovers = [];
for (const root of SCAN_ROOTS) {
  for (const path of walk(root)) {
    if (!SCAN_EXT.test(path) || isDeleted(path)) continue;
    const before = read(path);
    let text = stripMarked(path, before);
    if (path === "src/lib/db/schema.ts") text = pruneImports(text);
    if (text !== before) edits.set(path, text);
    if (path.endsWith(".md")) continue;
    for (const [index, line] of text.split("\n").entries()) {
      if (LEFTOVER.test(line)) leftovers.push(`  ${path}:${index + 1}  ${line.trim()}`);
    }
  }
}
if (leftovers.length > 0)
  fail(`Kode ini masih memakai modul Example. Arahkan ke modul asli dulu:\n${leftovers.join("\n")}`);

const pkg = JSON.parse(read("package.json"));
delete pkg.scripts["remove:example"];
edits.set("package.json", `${JSON.stringify(pkg, null, 2)}\n`);

console.log(`Hapus modul Example${dryRun ? " (dry run)" : ""}. Acuan baru: ${references.join(", ")}`);
for (const path of DELETE_PATHS) if (existsSync(join(ROOT, path))) console.log(`  hapus   ${path}`);
for (const path of edits.keys()) console.log(`  ubah    ${path}`);
console.log("  buat    database/migrations (DROP TABLE example_sale_items, example_sales, examples)");
if (dryRun) process.exit(0);

// Perubahan schema yang belum punya migration dibuatkan lebih dulu. Bila tercampur dengan
// DROP TABLE, drizzle-kit bisa mengira tabel baru adalah tabel Example yang diganti nama.
runTool("node_modules/drizzle-kit/bin.cjs", ["generate", "--name=before_remove_example"]);

for (const [path, text] of edits) writeFileSync(join(ROOT, path), text);
for (const path of DELETE_PATHS) rmSync(join(ROOT, path), { recursive: true, force: true });
runTool("node_modules/prettier/bin/prettier.cjs", ["--write", "--log-level=warn", ...edits.keys()]);
runTool("node_modules/drizzle-kit/bin.cjs", ["generate", "--name=remove_example"]);

console.log(`
Selesai. Berikutnya:
  1. Periksa SQL migration baru (hanya DROP TABLE modul Example), lalu: pnpm db:migrate
  2. pnpm typecheck && pnpm lint
  3. Lengkapi baris "Contoh acuan" di CLAUDE.md bila perlu.`);

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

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

// Membuang bagian bertanda. Di CLAUDE.md bloknya diganti rujukan acuan yang baru.
function stripMarked(path, text) {
  const out = [];
  let inBlock = false;
  for (const line of text.split("\n")) {
    if (/(\/\/|<!--) \[example:start\]/.test(line)) {
      if (inBlock) fail(`${path}: blok [example:start] bersarang.`);
      inBlock = true;
      if (path === "CLAUDE.md") out.push(...referenceLines());
    } else if (/(\/\/|<!--) \[example:end\]/.test(line)) {
      if (!inBlock) fail(`${path}: [example:end] tanpa [example:start].`);
      inBlock = false;
    } else if (!inBlock && !/(\/\/|<!--) \[example\]/.test(line)) {
      out.push(line);
    }
  }
  if (inBlock) fail(`${path}: blok [example:start] tidak ditutup.`);
  return out.join("\n");
}

function referenceLines() {
  const list = references.map((name) => `\`src/features/${name}\` + \`src/app/(app)/${name}\``).join(", ");
  return [`- **Contoh acuan = modul asli**: ${list}.`, "  Tiru polanya, jangan menjelajah folder lain."];
}

// Import pg-core yang hanya dipakai tabel Example ikut dibuang. Generator menambahkannya lagi
// bila modul berikutnya membutuhkan.
function pruneImports(text) {
  return text.replace(/import \{\n([\s\S]*?)\n\} from "drizzle-orm\/pg-core";/, (block, names) => {
    const rest = text.replace(block, "").replace(/\/\/.*$/gm, "");
    const used = names.split("\n").filter((line) =>
      new RegExp(
        `\\b${line
          .trim()
          .replace(/^type /, "")
          .replace(/,.*$/, "")}\\b`,
      ).test(rest),
    );
    return `import {\n${used.join("\n")}\n} from "drizzle-orm/pg-core";`;
  });
}

function runTool(bin, args) {
  execFileSync(process.execPath, [join(ROOT, bin), ...args], { cwd: ROOT, stdio: "inherit" });
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
