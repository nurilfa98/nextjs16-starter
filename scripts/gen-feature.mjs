// Generator modul CRUD: dari satu berkas spesifikasi JSON, membuat modul lengkap yang
// mengikuti docs/CONVENTIONS.md dan docs/ARCHITECTURE.md (pola sama dengan
// features/users), sehingga waktu developer habis untuk aturan bisnis klien, bukan
// menyalin ±12 berkas.
//
//   pnpm gen:feature --example > specs/products.json   → contoh spesifikasi
//   pnpm gen:feature specs/products.json --dry-run      → lihat rencana, tanpa menulis
//   pnpm gen:feature specs/products.json                → buat modul + migration
//
// Yang dibuat / diubah:
//   src/lib/db/schema.ts                tabel baru (auditColumns, index, CHECK, FK RESTRICT)
//   src/lib/db/table-labels.ts          sebutan tabel untuk pesan "masih dipakai di data ..."
//   src/lib/auth/permissions.ts         "<entitas>:view" & "<entitas>:manage" + hak per role
//   src/lib/audit.ts, features/audit    aksi audit <ENTITAS>_CREATED/UPDATED/DELETED(/ACTIVATED/DEACTIVATED)
//   src/components/layout/nav-config.ts menu di kotak menu + label breadcrumb
//   src/features/<nama>/                constants, schemas, queries, actions, components/
//   src/app/(app)/<nama>/               daftar (cari, filter), tambah, detail/ubah/hapus
//
// Hapus = hapus permanen; data yang masih dirujuk tabel lain ditolak database (FK
// RESTRICT) dengan pesan jelas. "activeToggle": true = data master bisa Nonaktifkan.
//   database/migrations                 lewat drizzle-kit generate (tanpa koneksi database)
//
// Mode tenancy dibaca otomatis: multi tenant menambah tenant_id, requireTenant(), dan
// tenantScope() di setiap query. Selama starter belum ditetapkan modenya
// (scripts/setup-tenancy.mjs masih ada), wajib `--mode`:
//   --mode starter        modul menjadi bagian starter: versi single & multi digabung
//                         dengan penanda [multi-tenant]/[single-tenant] (docs/MULTI-TENANT.md)
//   --mode single|multi   khusus menguji satu mode (jangan di-commit ke starter)
//
// Opsi: --dry-run, --no-migration, --mode starter|single|multi, --example.
// Jalankan dengan working tree git yang bersih supaya hasilnya mudah ditinjau/dibatalkan.
// Format spesifikasi lengkap: docs/GENERATOR.md.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const option = (name) => {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
};

const EXAMPLE = {
  name: "products",
  singular: "product",
  label: "Produk",
  description: "Daftar produk & harga jual",
  icon: "PackageIcon",
  keywords: ["barang", "harga", "stok"],
  userAccess: "view",
  activeToggle: true,
  fields: [
    { name: "name", label: "Nama", type: "text", required: true, max: 100 },
    { name: "code", label: "Kode", type: "text", unique: true, max: 30 },
    {
      name: "category",
      label: "Kategori",
      type: "enum",
      required: true,
      options: { FOOD: "Makanan", DRINK: "Minuman", OTHER: "Lainnya" },
    },
    { name: "price", label: "Harga jual", type: "money", required: true },
    { name: "stock", label: "Stok", type: "integer" },
    { name: "expiryDate", label: "Kedaluwarsa", type: "date", list: false },
    { name: "isAvailable", label: "Tersedia untuk dijual", type: "boolean" },
    { name: "notes", label: "Catatan", type: "textarea" },
  ],
};

if (flag("--example")) {
  console.log(JSON.stringify(EXAMPLE, null, 2));
  process.exit(0);
}

const specPath = argv.find((arg) => !arg.startsWith("--") && arg !== option("--mode"));
if (!specPath)
  fail(
    "Pakai: pnpm gen:feature <spec.json> [--dry-run] [--no-migration]\nContoh spesifikasi: pnpm gen:feature --example",
  );

// ---------------------------------------------------------------------------
// Baca & validasi spesifikasi
// ---------------------------------------------------------------------------

const spec = readSpec(resolve(specPath));
const FIELD_TYPES = ["text", "textarea", "email", "phone", "integer", "money", "date", "boolean", "enum", "ref"];
const RESERVED = new Set([
  "id",
  "tenantId",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
  "createdByName",
  "updatedByName",
]);
const TONES = ["success", "active", "pending", "warning", "danger"];
const DEFAULT_MAX = { text: 100, textarea: 500, email: 100, phone: 20 };
// Data master yang bisa dinonaktifkan (kolom is_active, tombol Nonaktifkan/Aktifkan,
// filter, dan tidak muncul di pilihan modul lain saat nonaktif).
const ACTIVE = spec.activeToggle === true;
if (ACTIVE) RESERVED.add("isActive");
const AUDIT_SUFFIXES = ["CREATED", "UPDATED", "DELETED", ...(ACTIVE ? ["ACTIVATED", "DEACTIVATED"] : [])];

if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(spec.name ?? ""))
  fail('`name` wajib kebab-case jamak, mis. "products" atau "purchase-orders".');
if (!spec.label) fail('`label` (sebutan di UI, mis. "Produk") wajib diisi.');
if (!spec.description) fail("`description` (deskripsi menu, maks. ±35 karakter) wajib diisi.");
if (spec.description.length > 35)
  warn(`description ${spec.description.length} karakter; usahakan ≤ 35 agar muat dua baris di HP.`);
if (!Array.isArray(spec.fields) || spec.fields.length === 0) fail("`fields` wajib berisi minimal satu field.");
const userAccess = spec.userAccess ?? "view";
if (!["none", "view", "manage"].includes(userAccess)) fail('`userAccess` harus "none", "view", atau "manage".');

const N = names(spec.name, spec.singular);
const fields = spec.fields.map(normalizeField);
const title = fields.find((field) => field.type === "text");
if (!title) fail('Minimal satu field bertipe "text" (field text pertama menjadi judul data).');
title.required = true;
const seen = new Set();
for (const field of fields) {
  if (seen.has(field.name)) fail(`Field "${field.name}" ditulis dua kali.`);
  seen.add(field.name);
}
const enums = fields.filter((field) => field.type === "enum");
const refs = fields.filter((field) => field.type === "ref");
const uniques = fields.filter((field) => field.unique);
// Nomor dokumen otomatis (opsional): kolom `number` diisi lib/document-number.ts saat
// data dibuat, tidak ada di form, tampil sebagai kolom pertama tabel.
const doc = spec.documentNumber ? normalizeDocNumber(spec.documentNumber) : null;
if (doc && seen.has("number")) fail('Field "number" bentrok dengan documentNumber (kolom nomor dibuat otomatis).');
const docField = doc
  ? { name: "number", label: doc.label, type: "text", required: true, column: "number", max: 30 }
  : null;
const listed = [...(docField ? [docField] : []), ...fields.filter((field) => field !== title && field.list)].slice(
  0,
  4,
);
const icon = spec.icon ?? "FileTextIcon";

function normalizeDocNumber(raw) {
  if (!/^[A-Z][A-Z0-9]{0,9}$/.test(raw.prefix ?? ""))
    fail('documentNumber.prefix wajib huruf kapital/angka tanpa strip (maks. 10), mis. "INV".');
  if (!["monthly", "yearly"].includes(raw.reset)) fail('documentNumber.reset harus "monthly" atau "yearly".');
  return { prefix: raw.prefix, reset: raw.reset, label: raw.label ?? "Nomor" };
}

function normalizeField(raw) {
  const where = `Field "${raw.name}"`;
  if (!/^[a-z][a-zA-Z0-9]*$/.test(raw.name ?? "")) fail(`${where}: name wajib camelCase (Inggris), mis. "unitPrice".`);
  if (RESERVED.has(raw.name)) fail(`${where}: nama ini dipakai kolom standar, pilih nama lain.`);
  if (!raw.label) fail(`${where}: label wajib diisi.`);
  if (!FIELD_TYPES.includes(raw.type)) fail(`${where}: type harus salah satu dari ${FIELD_TYPES.join(", ")}.`);
  const field = {
    ...raw,
    column: toSnake(raw.name),
    required: raw.type === "boolean" ? false : !!raw.required,
    unique: !!raw.unique,
    max: raw.max ?? DEFAULT_MAX[raw.type],
    list: raw.list ?? raw.type !== "textarea",
    pascal: toPascal(raw.name),
    upper: toSnake(raw.name).toUpperCase(),
  };
  if (field.unique && !["text", "email", "phone"].includes(field.type))
    fail(`${where}: unique hanya untuk text, email, atau phone.`);
  if (field.type === "boolean" && !/^(is|has)[A-Z]/.test(field.name))
    fail(`${where}: boolean wajib berawalan is/has (CONVENTIONS.md 4.1), mis. "isActive".`);
  if (field.type === "date" && !/Date$/.test(field.name))
    fail(`${where}: date wajib berakhiran Date (kolom *_date), mis. "dueDate".`);
  if (field.type === "enum") {
    const entries = Object.entries(raw.options ?? {});
    if (entries.length === 0) fail(`${where}: enum wajib punya options { "NILAI": "Label" }.`);
    for (const [value] of entries)
      if (!/^[A-Z][A-Z0-9_]*$/.test(value)) fail(`${where}: nilai enum "${value}" wajib UPPER_SNAKE_CASE.`);
    field.options = entries;
    field.valuesConst = `${N.singularUpper}_${field.upper}_VALUES`;
    field.labelsConst = `${N.singularUpper}_${field.upper}_LABELS`;
    field.optionsConst = `${N.singularUpper}_${field.upper}_OPTIONS`;
    field.typeName = `${N.singularPascal}${field.pascal}`;
    // Opsional: enum status tampil sebagai badge berwarna (components/tone-badge.tsx).
    if (raw.tones) {
      for (const [value] of entries)
        if (!TONES.includes(raw.tones[value]))
          fail(`${where}: tones.${value} harus salah satu dari ${TONES.join(", ")}.`);
      field.tonesConst = `${N.singularUpper}_${field.upper}_TONES`;
    }
  }
  if (field.type === "ref") {
    if (!/Id$/.test(field.name))
      fail(`${where}: ref wajib berakhiran Id (kolom <tabel_tunggal>_id), mis. "customerId".`);
    if (!raw.references) fail(`${where}: ref wajib punya "references" (nama tabel, mis. "customers").`);
    field.base = field.name.replace(/Id$/, "");
    field.basePascal = toPascal(field.base);
    field.refVar = toCamel(raw.references.replace(/_/g, "-"));
    field.refLabel = raw.refLabel ?? "name";
    field.alias = `${field.base}Ref`;
    field.labelKey = `${field.base}Label`;
    field.optionsProp = `${field.base}Options`;
    field.optionsFn = `list${field.basePascal}Options`;
    field.existsFn = `${field.base}Exists`;
  }
  return field;
}

// ---------------------------------------------------------------------------
// Mode tenancy & pengecekan bentrok
// ---------------------------------------------------------------------------

const read = (path) => readFileSync(join(ROOT, path), "utf8");
const starterUnset = existsSync(join(ROOT, "scripts/setup-tenancy.mjs"));
let mode = option("--mode");
if (mode && !["starter", "single", "multi"].includes(mode)) fail("--mode harus starter, single, atau multi.");
if (mode === "starter" && !starterUnset) fail("--mode starter hanya untuk repo starter (setup-tenancy.mjs masih ada).");
if (!mode) {
  if (starterUnset) {
    fail(
      "Model tenancy belum ditetapkan (scripts/setup-tenancy.mjs masih ada).\n" +
        "Jalankan dulu: node scripts/setup-tenancy.mjs <single|multi> (lihat docs/MULTI-TENANT.md).\n" +
        "Modul untuk starter sendiri: --mode starter. Khusus menguji: --mode single|multi.",
    );
  }
  const tenancy = existsSync(join(ROOT, "src/lib/tenancy.ts")) ? read("src/lib/tenancy.ts") : "";
  mode = /TENANCY_MODE = "multi"/.test(tenancy) ? "multi" : "single";
}
const STARTER = mode === "starter";
// Mode starter memakai aturan multi untuk pengecekan; berkasnya disusun dua kali (lihat build()).
let MULTI = mode !== "single";

const SCHEMA = "src/lib/db/schema.ts";
const schemaText = read(SCHEMA);
const featureDir = `src/features/${N.kebab}`;
const routeDir = `src/app/(app)/${N.kebab}`;
if (existsSync(join(ROOT, featureDir))) fail(`${featureDir} sudah ada.`);
if (existsSync(join(ROOT, routeDir))) fail(`${routeDir} sudah ada.`);
if (new RegExp(`^export const \\w+ = pgTable\\(\\s*"${N.table}"`, "m").test(schemaText))
  fail(`Tabel "${N.table}" sudah ada di ${SCHEMA}.`);
if (new RegExp(`^export const ${N.tableVar}\\b`, "m").test(schemaText))
  fail(`Nama "${N.tableVar}" sudah dipakai di ${SCHEMA}.`);
if (read("src/lib/auth/permissions.ts").includes(`"${N.singularKebab}:view"`))
  fail(`Permission "${N.singularKebab}:view" sudah ada.`);
if (!existsSync(join(ROOT, "node_modules/lucide-react/dist/lucide-react.d.ts")))
  fail("node_modules belum ada. Jalankan `pnpm install` dulu.");
if (!new RegExp(`\\b${icon}\\b`).test(read("node_modules/lucide-react/dist/lucide-react.d.ts")))
  fail(`Ikon "${icon}" tidak ada di lucide-react (https://lucide.dev/icons).`);

// Tabel rujukan (ref) wajib berpola tabel bisnis: ada di schema, auditColumns, kolom label
// wajib diisi, dan (multi tenant) punya tenant_id agar pilihan disaring per usaha. Bila
// tabel itu punya is_active, pilihan hanya data yang aktif.
for (const field of refs) {
  const block = tableBlock(schemaText, field.refVar);
  if (!block)
    fail(
      `Field "${field.name}": tabel ${field.refVar} (references "${field.references}") tidak ditemukan di ${SCHEMA}. Buat modulnya dulu.`,
    );
  if (!block.includes("auditColumns()"))
    fail(`Field "${field.name}": tabel ${field.refVar} tidak memakai auditColumns().`);
  field.refActive = /\bisActive: boolean\(/.test(block);
  if (!new RegExp(`\\b${field.refLabel}:[^\\n]*\\.notNull\\(\\)`).test(block))
    fail(
      `Field "${field.name}": kolom label "${field.refLabel}" di ${field.refVar} tidak ada atau tidak notNull (atur dengan "refLabel").`,
    );
  if (MULTI && !block.includes("tenantColumn()"))
    fail(`Field "${field.name}": tabel ${field.refVar} belum punya tenantColumn().`);
}

// ---------------------------------------------------------------------------
// Susun berkas
// ---------------------------------------------------------------------------

// path → isi berkas (baru / diubah). Template membaca MULTI saat dipanggil.
function build() {
  const created = new Map();
  const edited = new Map();
  if (enums.length > 0) created.set(`${featureDir}/constants.ts`, constantsFile());
  created.set(`${featureDir}/schemas.ts`, schemasFile());
  created.set(`${featureDir}/queries.ts`, queriesFile());
  created.set(`${featureDir}/actions.ts`, actionsFile());
  created.set(`${featureDir}/components/${N.kebab}-table.tsx`, tableFile());
  created.set(`${featureDir}/components/${N.singularKebab}-form.tsx`, formFile());
  created.set(`${featureDir}/components/${N.singularKebab}-actions.tsx`, rowActionsFile());
  created.set(`${routeDir}/page.tsx`, listPageFile());
  created.set(`${routeDir}/new/page.tsx`, newPageFile());
  created.set(`${routeDir}/[id]/page.tsx`, detailPageFile());

  edited.set(SCHEMA, schemaEdit(schemaText));
  edited.set("src/lib/auth/permissions.ts", permissionsEdit(read("src/lib/auth/permissions.ts")));
  edited.set(
    "src/lib/audit.ts",
    insertAt(
      read("src/lib/audit.ts"),
      "src/lib/audit.ts",
      "gen:audit-actions",
      AUDIT_SUFFIXES.map((suffix) => `"${N.singularUpper}_${suffix}",`),
    ),
  );
  edited.set("src/features/audit/constants.ts", auditConstantsEdit(read("src/features/audit/constants.ts")));
  edited.set(
    "src/lib/db/table-labels.ts",
    insertAt(read("src/lib/db/table-labels.ts"), "src/lib/db/table-labels.ts", "gen:table-labels", [
      `${N.table}: ${JSON.stringify(spec.label)},`,
    ]),
  );
  edited.set("src/components/layout/nav-config.ts", navEdit(read("src/components/layout/nav-config.ts")));
  return { created, edited };
}

let created;
let edited;
if (STARTER) {
  MULTI = false;
  const single = build();
  MULTI = true;
  const multi = build();
  created = await mergeModes(single.created, multi.created);
  edited = await mergeModes(single.edited, multi.edited);
} else {
  ({ created, edited } = build());
}

const migrate = !flag("--no-migration");
console.log(`Modul ${N.kebab} (${spec.label}), mode ${mode}${flag("--dry-run") ? " (dry run)" : ""}`);
for (const path of created.keys()) console.log(`  buat    ${path}`);
for (const path of edited.keys()) console.log(`  ubah    ${path}`);
if (migrate) console.log(`  buat    database/migrations (drizzle-kit generate --name=${N.table})`);
if (flag("--dry-run")) process.exit(0);

for (const [path, text] of [...created, ...edited]) {
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), text);
}
runTool("node_modules/prettier/bin/prettier.cjs", ["--write", ...created.keys(), ...edited.keys()]);
if (migrate) runTool("node_modules/drizzle-kit/bin.cjs", ["generate", `--name=${N.table}`]);

console.log(`
Selesai. Berikutnya:
  1. Periksa SQL migration baru, lalu: pnpm db:migrate
  2. pnpm typecheck && pnpm lint
  3. pnpm dev → buka menu "${spec.label}" (${N.route})
  4. Tambahkan aturan bisnis khusus di ${featureDir}/actions.ts (cari "Aturan bisnis"),
     dan catat di docs/BUSINESS-FLOW.md bila ada.`);
if (MULTI) console.log("  5. Uji isolasi: data usaha A tidak terlihat dari usaha B (docs/MULTI-TENANT.md bagian 6).");

// ===========================================================================
// Template berkas baru
// ===========================================================================

function constantsFile() {
  return `// Nilai tetap modul ${spec.label}. Nilai yang sama ditulis di CHECK constraint
// tabel ${N.table} (src/lib/db/schema.ts): ubah keduanya bersamaan, lalu pnpm db:generate.
${enums.some((field) => field.tonesConst) ? '\nimport type { Tone } from "@/components/tone-badge";\n' : ""}
${enums
  .map(
    (field) => `// ${field.label}
export const ${field.valuesConst} = [${field.options.map(([value]) => `"${value}"`).join(", ")}] as const;
export type ${field.typeName} = (typeof ${field.valuesConst})[number];

export const ${field.labelsConst}: Record<${field.typeName}, string> = {
${field.options.map(([value, label]) => `  ${value}: ${JSON.stringify(label)},`).join("\n")}
};
${
  field.tonesConst
    ? `
// Warna badge (arti warna: components/tone-badge.tsx).
export const ${field.tonesConst}: Record<${field.typeName}, Tone> = {
${field.options.map(([value]) => `  ${value}: "${field.tones[value]}",`).join("\n")}
};
`
    : ""
}
export const ${field.optionsConst} = ${field.valuesConst}.map((value) => ({ value, label: ${field.labelsConst}[value] }));
`,
  )
  .join("\n")}`;
}

function zodFor(field) {
  const label = JSON.stringify(field.label);
  const opt = field.required ? "" : "optional";
  const name = (base) => (opt ? `optional${base[0].toUpperCase()}${base.slice(1)}` : base);
  switch (field.type) {
    case "text":
    case "textarea":
      return `${name("textField")}(${label}, ${field.max})`;
    case "email":
      return `${name("emailField")}(${label})`;
    case "phone":
      return `${name("phoneField")}(${label})`;
    case "integer":
      return `${name("integerField")}(${label}, { min: ${field.min ?? 0} })`;
    case "money":
      return `${name("rupiahField")}(${label})`;
    case "date":
      return `${name("dateField")}(${label})`;
    case "boolean":
      return "z.boolean()";
    case "enum":
      return `${name("enumField")}(${field.valuesConst}, ${label})`;
    case "ref":
      return `${name("idField")}(${label})`;
  }
}

function schemasFile() {
  const builders = [
    ...new Set(
      fields
        .map(zodFor)
        .map((code) => code.match(/^(\w+)\(/)?.[1])
        .filter(Boolean),
    ),
  ].sort();
  const enumImports = enums.flatMap((field) => [field.valuesConst, `type ${field.typeName}`]);
  return `// Skema validasi form ${spec.label} dan filter daftar. Field builder di lib/validation.ts
// sekaligus merapikan data (trim, isian kosong → null, angka tanpa titik ribuan).
//
// Referensi: node_modules/next/dist/docs/01-app/02-guides/forms.md (bagian "Form validation")

import { z } from "zod";
import { idParam${enums.length || ACTIVE ? ", parseParam" : ""}, type SearchParams } from "@/lib/filters";
${builders.length ? `import { ${builders.join(", ")} } from "@/lib/validation";` : ""}
${enumImports.length ? `import { ${enumImports.join(", ")} } from "./constants";` : ""}

export const ${N.singularCamel}Schema = z.object({
${fields.map((field) => `  ${field.name}: ${zodFor(field)},`).join("\n")}
});

export type ${N.singularPascal}Input = z.infer<typeof ${N.singularCamel}Schema>;

// id yang dikirim browser (hidden input / argumen action) juga wajib divalidasi.
export const ${N.singularCamel}IdSchema = idParam;

// Filter daftar dari URL (${N.route}?${[...enums.map((field) => `${field.name}=...`), ...(ACTIVE ? ["active=1|0"] : [])].join("&")}). Nilai tidak valid diabaikan.
export type ${N.singularPascal}Filters = ${
    enums.length || ACTIVE
      ? `{
${enums.map((field) => `  ${field.name}?: ${field.typeName};`).join("\n")}${ACTIVE ? `\n  active?: "1" | "0";` : ""}
}`
      : "Record<string, never>"
  };

export function parse${N.singularPascal}Filters(params: SearchParams): ${N.singularPascal}Filters {
${enums.length || ACTIVE ? "" : "  void params; // modul ini belum punya filter\n"}  return {
${enums.map((field) => `    ${field.name}: parseParam(z.enum(${field.valuesConst}), params.${field.name}),`).join("\n")}${ACTIVE ? `\n    active: parseParam(z.enum(["1", "0"]), params.active),` : ""}
  };
}
`;
}

function queriesFile() {
  const tables = [...new Set([N.tableVar, "users", ...refs.map((field) => field.refVar)])].sort();
  const tp = MULTI ? "tenantId: string, " : "";
  const scope = (table) => (MULTI ? `tenantScope(${table}.tenantId, tenantId)` : "");
  const enumTypes = enums.map((field) => field.typeName);
  const byId = (table, value) =>
    MULTI ? `and(eq(${table}.id, ${value}), ${scope(table)})` : `eq(${table}.id, ${value})`;
  const refJoins = refs
    .map((field) => `\n    .leftJoin(${field.alias}, eq(${N.tableVar}.${field.name}, ${field.alias}.id))`)
    .join("");
  const listWhere = [
    ...(MULTI ? [scope(N.tableVar)] : []),
    ...enums.map(
      (field) => `filters.${field.name} ? eq(${N.tableVar}.${field.name}, filters.${field.name}) : undefined`,
    ),
    ...(ACTIVE ? [`filters.active ? eq(${N.tableVar}.isActive, filters.active === "1") : undefined`] : []),
  ];
  const needAnd = MULTI || listWhere.length > 1 || refs.some((field) => field.refActive);
  const needOr = refs.some((field) => field.refActive);
  const drizzleImports = [
    ...(needAnd ? ["and"] : []),
    ...(!doc || refs.length ? ["asc"] : []),
    ...(doc ? ["desc"] : []),
    "eq",
    ...(needOr ? ["or"] : []),
  ];
  const where =
    listWhere.length === 0
      ? ""
      : listWhere.length === 1
        ? `\n    .where(${listWhere[0]})`
        : `\n    .where(\n      and(\n${listWhere.map((line) => `        ${line},`).join("\n")}\n      ),\n    )`;
  const optionWhere = (field) => {
    const conditions = [
      ...(MULTI ? [scope(field.refVar)] : []),
      ...(field.refActive
        ? [`or(eq(${field.refVar}.isActive, true), currentId ? eq(${field.refVar}.id, currentId) : undefined)`]
        : []),
    ];
    if (conditions.length === 0) return "";
    return `\n    .where(${conditions.length === 1 ? conditions[0] : `and(${conditions.join(", ")})`})`;
  };
  const existsWhere = (field) =>
    field.refActive
      ? `and(eq(${field.refVar}.id, id), ${MULTI ? `${scope(field.refVar)}, ` : ""}eq(${field.refVar}.isActive, true))`
      : byId(field.refVar, "id");
  return `// Query database modul ${spec.label}. Hasilnya DTO yang aman dikirim ke komponen.
//
// Pemanggil WAJIB sudah mengecek izin (${MULTI ? "requireTenant" : "requirePermission"}("${N.singularKebab}:view")) sebelum
// memakai fungsi di sini.${MULTI ? " Setiap query menyaring tenantScope() (data usaha lain tidak pernah terbaca)." : ""}
// \`await io()\` di awal setiap fungsi: lihat penjelasan di features/users/queries.ts.

import "server-only";
import { ${drizzleImports.join(", ")} } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { io } from "next/cache";
${refs.length ? 'import type { SelectOption } from "@/components/option-select";' : ""}
import { actorDisplay } from "@/lib/actor";
${MULTI ? 'import { tenantScope } from "@/lib/auth/tenant-scope";' : ""}
import { db } from "@/lib/db";
import { ${tables.join(", ")} } from "@/lib/db/schema";
${enumTypes.length ? `import type { ${enumTypes.join(", ")} } from "./constants";` : ""}
import type { ${N.singularPascal}Filters } from "./schemas";

// Pembuat & pengubah terakhir (halaman detail). Alias karena tabel users di-join dua kali.
const creator = alias(users, "creator");
const updater = alias(users, "updater");
${refs.map((field) => `const ${field.alias} = alias(${field.refVar}, "${toSnake(field.alias)}");`).join("\n")}

const COLUMNS = {
  id: ${N.tableVar}.id,
${doc ? `  number: ${N.tableVar}.number,\n` : ""}${fields.map((field) => `  ${field.name}: ${N.tableVar}.${field.name},`).join("\n")}
${refs.map((field) => `  ${field.labelKey}: ${field.alias}.${field.refLabel},`).join("\n")}${ACTIVE ? `\n  isActive: ${N.tableVar}.isActive,` : ""}
  createdAt: ${N.tableVar}.createdAt,
  updatedAt: ${N.tableVar}.updatedAt,
};

function select${N.pluralPascal}() {
  return db.select(COLUMNS).from(${N.tableVar})${refJoins};
}

type Row = Awaited<ReturnType<typeof select${N.pluralPascal}>>[number];
${enums.length ? "\n// Nilai enum dijamin CHECK constraint di database." : ""}
function to${N.singularPascal}(row: Row) {
  return {
    ...row,
${enums.map((field) => `    ${field.name}: row.${field.name} as ${field.typeName}${field.required ? "" : " | null"},`).join("\n")}
  };
}

export type ${N.singularPascal}Item = ReturnType<typeof to${N.singularPascal}>;

export async function list${N.pluralPascal}(${tp}filters: ${N.singularPascal}Filters): Promise<${N.singularPascal}Item[]> {
  await io();${enums.length || ACTIVE ? "" : "\n  void filters; // modul ini belum punya filter"}
  const rows = await select${N.pluralPascal}()${where}
    .orderBy(${doc ? `desc(${N.tableVar}.createdAt)` : `asc(${N.tableVar}.${title.name})`});
  return rows.map(to${N.singularPascal});
}

// Satu data, beserta pembuat & pengubah terakhir (actorDisplay: akun Superadmin tersamar).
export async function get${N.singularPascal}(${tp}id: string) {
  await io();
  const [row] = await db
    .select({
      ...COLUMNS,
      creatorName: creator.fullName,
      creatorRole: creator.role,
      creatorActive: creator.isActive,
      updaterName: updater.fullName,
      updaterRole: updater.role,
      updaterActive: updater.isActive,
    })
    .from(${N.tableVar})${refJoins}
    .leftJoin(creator, eq(${N.tableVar}.createdBy, creator.id))
    .leftJoin(updater, eq(${N.tableVar}.updatedBy, updater.id))
    .where(${byId(N.tableVar, "id")})
    .limit(1);
  if (!row) return null;
  const { creatorName, creatorRole, creatorActive, updaterName, updaterRole, updaterActive, ...item } = row;
  return {
    ...to${N.singularPascal}(item),
    createdByName: actorDisplay(creatorName, creatorRole, creatorActive),
    updatedByName: actorDisplay(updaterName, updaterRole, updaterActive),
  };
}

export type ${N.singularPascal}Detail = NonNullable<Awaited<ReturnType<typeof get${N.singularPascal}>>>;
${refs
  .map(
    (field) => `
// Pilihan dropdown "${field.label}" di form.${field.refActive ? ` Hanya yang aktif, ditambah pilihan yang sedang\n// tersimpan (\`currentId\`) agar data lama tetap bisa dibuka & disimpan.` : ""}
export async function ${field.optionsFn}(${[MULTI ? "tenantId: string" : "", field.refActive ? "currentId?: string | null" : ""].filter(Boolean).join(", ")}): Promise<SelectOption[]> {
  await io();
  return db
    .select({ value: ${field.refVar}.id, label: ${field.refVar}.${field.refLabel} })
    .from(${field.refVar})${optionWhere(field)}
    .orderBy(asc(${field.refVar}.${field.refLabel}));
}

// Dipakai Server Action: id kiriman browser harus milik data yang ada${MULTI ? " di usaha yang sama" : ""}${field.refActive ? " dan aktif" : ""}.
export async function ${field.existsFn}(${tp}id: string) {
  const [row] = await db
    .select({ id: ${field.refVar}.id })
    .from(${field.refVar})
    .where(${existsWhere(field)})
    .limit(1);
  return !!row;
}
`,
  )
  .join("")}`;
}
function actionsFile() {
  const ta = MULTI ? "actor.tenantId, " : "";
  const tenantAudit = MULTI ? "\n          tenantId: actor.tenantId," : "";
  const byId = (value) =>
    MULTI
      ? `and(eq(${N.tableVar}.id, ${value}), tenantScope(${N.tableVar}.tenantId, actor.tenantId))`
      : `eq(${N.tableVar}.id, ${value})`;
  const hasUnique = uniques.length > 0;
  const uniqueKey = (field) => (MULTI ? `uq_${N.table}_tenant_id_${field.column}` : `uq_${N.table}_${field.column}`);
  const queriesImports = [`get${N.singularPascal}`, ...refs.map((field) => field.existsFn)].sort();
  const helpers = [
    "FORBIDDEN",
    "diffValues",
    "inUseResult",
    "invalidInput",
    ...(hasUnique || refs.length ? ["fieldError"] : []),
  ].sort((a, b) => a.localeCompare(b));
  const audit = (action, entity, extra) => `await logAudit(
        {
          userId: actor.id,
          action: ${action.startsWith("(") ? action : `"${N.singularUpper}_${action}"`},${tenantAudit}
          entityName: "${N.table}",
          entityId: ${entity},${extra}
          ipAddress: ip,
        },
        tx,
      );`;
  const saveCatch = hasUnique ? "\n  } catch (error) {\n    return uniqueError(error);\n  }" : "";
  const tryOpen = hasUnique ? "  try {\n" : "";
  const indent = (text) => (hasUnique ? text.replace(/^/gm, "  ") : text);
  // Salinan isi data di audit log saat dihapus permanen (jejak bila perlu dimasukkan ulang).
  const snapshot = [...(doc ? ["number"] : []), ...fields.map((field) => field.name)]
    .map((name) => `${name}: target.${name}`)
    .join(", ");

  return `// Server Action modul ${spec.label}. Urutan setiap action (docs/ARCHITECTURE.md bagian 3):
//
//   1. validasi input (zod)       → pesan per isian
//   2. izin                       → verifySession() + can(user, "${N.singularKebab}:manage")${MULTI ? " + usaha yang dibuka" : ""}
//   3. cek data target & rujukan  → ada${MULTI ? ", milik usaha yang sama" : ""}
//   4. simpan + audit             → satu transaksi
//   5. revalidatePath → ActionResult
//
// Hapus = hapus permanen (isi data disalin ke audit log). Data yang masih dipakai tabel
// lain ditolak database (foreign key RESTRICT) → inUseResult().${ACTIVE ? " Data yang sudah dipakai\n// dinonaktifkan (setActive), bukan dihapus." : ""} createdBy/updatedBy${MULTI ? " dan tenantId" : ""} diisi dari
// sesi, tidak pernah dari input browser.
//
// Aturan bisnis khusus modul ini (mis. "harga tidak boleh di bawah modal") ditulis di
// fungsi checkBusinessRules() di bawah, atau service.ts bila berupa hitungan murni.

"use server";

import { ${MULTI ? "and, " : ""}eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
${ACTIVE ? 'import { z } from "zod";\n' : ""}import { ${helpers.join(", ")} } from "@/lib/action-helpers";
import { logAudit } from "@/lib/audit";
import { verifySession } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
${MULTI ? 'import { tenantScope } from "@/lib/auth/tenant-scope";' : ""}
import { db, referencingTable${hasUnique ? ", violatedConstraint" : ""} } from "@/lib/db";
import { ${N.tableVar} } from "@/lib/db/schema";
${doc ? 'import { nextDocumentNumber } from "@/lib/document-number";\n' : ""}import { getClientIp } from "@/lib/request";
import type { ActionResult } from "@/types/action-result";
import { ${queriesImports.join(", ")} } from "./queries";
import { ${N.singularCamel}IdSchema, ${N.singularCamel}Schema, type ${N.singularPascal}Input } from "./schemas";

const NOT_FOUND = { success: false, message: ${JSON.stringify(`${spec.label} tidak ditemukan.`)} } as const;
${
  hasUnique
    ? `
// Nilai unik yang bentrok (nama constraint di schema.ts) → pesan di isian yang bersangkutan.
const UNIQUE_FIELDS: Record<string, { field: string; message: string }> = {
${uniques.map((field) => `  ${uniqueKey(field)}: { field: "${field.name}", message: ${JSON.stringify(`${field.label} sudah dipakai`)} },`).join("\n")}
};
`
    : ""
}
export type Save${N.singularPascal}Result = { id: string };

// ---------------------------------------------------------------------------
// Tambah & ubah
// ---------------------------------------------------------------------------

export async function create${N.singularPascal}(
  _prevState: ActionResult<Save${N.singularPascal}Result> | undefined,
  formData: FormData,
): Promise<ActionResult<Save${N.singularPascal}Result>> {
  const parsed = ${N.singularCamel}Schema.safeParse(readForm(formData));
  if (!parsed.success) return invalidInput(parsed.error);

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const data = parsed.data;
  const ruleError = await checkBusinessRules(${ta}data);
  if (ruleError) return ruleError;

  const ip = await getClientIp();
${tryOpen}${indent(`  const id = await db.transaction(async (tx) => {${
    doc
      ? `
    // Nomor diambil di transaksi yang sama: batal simpan = nomor ikut batal (tanpa lompatan).
    const number = await nextDocumentNumber(tx, { prefix: "${doc.prefix}", reset: "${doc.reset}"${MULTI ? ", tenantId: actor.tenantId" : ""} });`
      : ""
  }
    const [created] = await tx
      .insert(${N.tableVar})
      .values({ ...data,${doc ? " number," : ""}${MULTI ? " tenantId: actor.tenantId," : ""} createdBy: actor.id, updatedBy: actor.id })
      .returning({ id: ${N.tableVar}.id });
    ${audit("CREATED", "created.id", doc ? "\n          newValues: { number, ...data }," : "\n          newValues: data,")}
    return created.id;
  });
  revalidate${N.pluralPascal}();
  return { success: true, data: { id } };`)}${saveCatch}
}

export async function update${N.singularPascal}(
  _prevState: ActionResult<Save${N.singularPascal}Result> | undefined,
  formData: FormData,
): Promise<ActionResult<Save${N.singularPascal}Result>> {
  const id = ${N.singularCamel}IdSchema.safeParse(formData.get("id"));
  if (!id.success) return NOT_FOUND;

  const parsed = ${N.singularCamel}Schema.safeParse(readForm(formData));
  if (!parsed.success) return invalidInput(parsed.error);

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const before = await get${N.singularPascal}(${ta}id.data);
  if (!before) return NOT_FOUND;

  const data = parsed.data;
  const ruleError = await checkBusinessRules(${ta}data, before);
  if (ruleError) return ruleError;

  const { oldValues, newValues } = diffValues(before, data);
  // Tidak ada yang berubah: tidak perlu menulis ke database maupun audit log.
  if (Object.keys(newValues).length === 0) return { success: true, data: { id: before.id } };

  const ip = await getClientIp();
${tryOpen}${indent(`  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(${N.tableVar})
      .set({ ...data, updatedBy: actor.id })
      .where(${byId("before.id")})
      .returning({ id: ${N.tableVar}.id });
    if (!row) return false;
    ${audit("UPDATED", "before.id", "\n          oldValues,\n          newValues,")}
    return true;
  });
  if (!updated) return NOT_FOUND;`)}${saveCatch}

  revalidate${N.pluralPascal}();
  return { success: true, data: { id: before.id } };
}
${
  ACTIVE
    ? `
// ---------------------------------------------------------------------------
// Aktifkan / nonaktifkan. Data nonaktif tidak muncul di pilihan modul lain, riwayat
// tetap utuh. Dipanggil dari event handler: argumen divalidasi ulang.
// ---------------------------------------------------------------------------

export async function set${N.singularPascal}Active(${N.singularCamel}Id: string, active: boolean): Promise<ActionResult> {
  const input = z.object({ id: ${N.singularCamel}IdSchema, active: z.boolean() }).safeParse({ id: ${N.singularCamel}Id, active });
  if (!input.success) return NOT_FOUND;

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const ip = await getClientIp();
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(${N.tableVar})
      .set({ isActive: input.data.active, updatedBy: actor.id })
      .where(${byId("input.data.id")})
      .returning({ id: ${N.tableVar}.id });
    if (!row) return false;
    ${audit(`(input.data.active ? "${N.singularUpper}_ACTIVATED" : "${N.singularUpper}_DEACTIVATED")`, "row.id", "")}
    return true;
  });
  if (!updated) return NOT_FOUND;

  revalidate${N.pluralPascal}();
  return { success: true, data: undefined };
}
`
    : ""
}
// ---------------------------------------------------------------------------
// Hapus permanen. Dipanggil dari event handler: argumen divalidasi ulang.
// ---------------------------------------------------------------------------

export async function delete${N.singularPascal}(${N.singularCamel}Id: string): Promise<ActionResult> {
  const id = ${N.singularCamel}IdSchema.safeParse(${N.singularCamel}Id);
  if (!id.success) return NOT_FOUND;

  const actor = await getManager();
  if (!actor) return FORBIDDEN;

  const target = await get${N.singularPascal}(${ta}id.data);
  if (!target) return NOT_FOUND;

  const ip = await getClientIp();
  try {
    const deleted = await db.transaction(async (tx) => {
      const [row] = await tx
        .delete(${N.tableVar})
        .where(${byId("target.id")})
        .returning({ id: ${N.tableVar}.id });
      if (!row) return false;
      ${audit("DELETED", "target.id", `\n          oldValues: { ${snapshot} },`).replace(/\n/g, "\n  ")}
      return true;
    });
    if (!deleted) return NOT_FOUND;
  } catch (error) {
    // Masih dirujuk tabel lain (foreign key RESTRICT).
    const table = referencingTable(error);
    if (table === null) throw error;
    return inUseResult(${JSON.stringify(`${spec.label} ini`)}, table${ACTIVE ? ", true" : ""});
  }

  revalidate${N.pluralPascal}();
  return { success: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Helper (tanpa export → bukan Server Action, tidak bisa dipanggil dari browser)
// ---------------------------------------------------------------------------

// Pelaku yang boleh mengelola data ini${MULTI ? " beserta usaha yang sedang dibuka" : ""}, atau null.
async function getManager() {
  const user = await verifySession();
  if (!can(user, "${N.singularKebab}:manage")) return null;
${MULTI ? "  if (!user.activeTenant) return null;\n  return { ...user, tenantId: user.activeTenant.id };" : "  return user;"}
}

// Isian form → objek mentah untuk zod. Checkbox mengirim "on" bila dicentang.
function readForm(formData: FormData) {
  return {
${fields.map((field) => (field.type === "boolean" ? `    ${field.name}: formData.get("${field.name}") === "on",` : `    ${field.name}: formData.get("${field.name}") ?? "",`)).join("\n")}
  };
}

// Aturan bisnis yang butuh database. \`before\` = data lama saat mengubah. Kembalikan
// fieldError(...) atau { success: false, message } untuk menolak; null = lolos.${refs.length ? "\n// Rujukan (dropdown) dicek di sini karena id-nya dari browser; rujukan yang tidak\n// berubah tidak dicek ulang (boleh tetap menunjuk data yang kini nonaktif)." : ""}
async function checkBusinessRules(${MULTI ? "tenantId: string, " : ""}data: ${N.singularPascal}Input, before?: ${N.singularPascal}Input) {
${refs.map((field) => `  if (data.${field.name} && data.${field.name} !== before?.${field.name} && !(await ${field.existsFn}(${MULTI ? "tenantId, " : ""}data.${field.name}))) {\n    return fieldError("${field.name}", ${JSON.stringify(field.refActive ? `${field.label} tidak ditemukan atau nonaktif` : `${field.label} tidak ditemukan`)});\n  }`).join("\n")}${refs.length ? "\n" : `  void data;\n  void before;${MULTI ? "\n  void tenantId;" : ""}\n`}  return null;
}
${
  hasUnique
    ? `
function uniqueError(error: unknown) {
  const hit = UNIQUE_FIELDS[violatedConstraint(error) ?? ""];
  if (!hit) throw error;
  return fieldError(hit.field, hit.message);
}
`
    : ""
}
// "layout" mencakup ${N.route}, ${N.route}/new, dan ${N.route}/[id].
function revalidate${N.pluralPascal}() {
  revalidatePath("${N.route}", "layout");
}
`;
}
// Ekspresi tampilan satu nilai (dipakai tabel, kartu HP, dan detail baca saja).
function display(field, expr) {
  const orDash = (code) => (field.required ? code : `${expr} === null ? "-" : ${code}`);
  switch (field.type) {
    case "phone":
      return field.required ? `formatPhone(${expr})` : `${expr} ? formatPhone(${expr}) : "-"`;
    case "integer":
      return orDash(`formatNumber(${expr})`);
    case "money":
      return orDash(`formatRupiah(${expr})`);
    case "date":
      return field.required ? `formatDateOnly(${expr})` : `${expr} ? formatDateOnly(${expr}) : "-"`;
    case "boolean":
      return `${expr} ? "Ya" : "Tidak"`;
    case "enum": {
      const label = `${field.labelsConst}[${expr}]`;
      const code = field.tonesConst ? `<ToneBadge tone={${field.tonesConst}[${expr}]}>{${label}}</ToneBadge>` : label;
      return field.required ? code : `${expr} ? ${code} : "-"`;
    }
    case "ref":
      return `${expr} ?? "-"`;
    default:
      return field.required ? expr : `${expr} ?? "-"`;
  }
}

// display() sebagai isi elemen JSX: badge ditulis langsung, selain itu dibungkus { }.
function displayChild(field, expr) {
  const code = display(field, expr);
  return code.startsWith("<") ? code : `{${code}}`;
}

function displayImports(list) {
  const lines = [];
  const format = new Set();
  for (const field of list) {
    if (field.type === "integer") format.add("formatNumber");
    if (field.type === "money") format.add("formatRupiah");
    if (field.type === "date") format.add("formatDateOnly");
  }
  if (format.size) lines.push(`import { ${[...format].sort().join(", ")} } from "@/lib/format";`);
  if (list.some((field) => field.type === "phone")) lines.push('import { formatPhone } from "@/lib/phone";');
  return lines;
}

function tableFile() {
  const isNumeric = (field) => ["integer", "money"].includes(field.type);
  const accessorKey = (field) => (field.type === "ref" ? field.labelKey : field.name);
  const sortFn = (field) =>
    ["text", "email", "textarea", "ref"].includes(field.type)
      ? "text"
      : ["integer", "money", "date"].includes(field.type)
        ? "basic"
        : null;
  const searchable = [title, ...listed.filter((field) => ["text", "email", "phone"].includes(field.type))].map(
    (field) => `"${field.name}"`,
  );
  const listedEnums = enums;
  const filterable = listedEnums.length > 0 || ACTIVE;
  const labelImports = [
    ...new Set([
      ...listed.filter((field) => field.tonesConst).map((field) => field.tonesConst),
      ...listedEnums.flatMap((field) => [field.labelsConst, field.valuesConst]),
    ]),
  ].sort();

  const columnDefs = listed
    .map((field, index) => {
      const className = [
        index === 0 ? "hidden sm:table-cell" : "hidden md:table-cell",
        "whitespace-nowrap",
        isNumeric(field) ? "text-right tabular-nums" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const sort = sortFn(field);
      return `const ${field.name}Column = column.accessor("${accessorKey(field)}", {
  header: ${JSON.stringify(field.label)},
  ${sort ? `sortFn: "${sort}"` : "enableSorting: false"},
  meta: { className: "${className}" },
  cell: ({ getValue }) => {
    const value = getValue();
    return ${display(field, "value")};
  },
});`;
    })
    .join("\n\n");
  const columnNames = listed.map((field) => `${field.name}Column`);
  const filterKeys = [...listedEnums.map((field) => field.name), ...(ACTIVE ? ["active"] : [])];
  const filterSelects = [
    ...listedEnums.map(
      (field) => `          <DataTableFilterSelect
            label=${JSON.stringify(field.label)}
            value={filters.${field.name} ?? FILTER_ALL}
            options={${field.upper}_FILTER_OPTIONS}
            onValueChange={(${field.name}) => setFilters({ ${field.name} })}
          />`,
    ),
    ...(ACTIVE
      ? [
          `          <DataTableFilterSelect
            label="Status aktif"
            value={filters.active ?? FILTER_ALL}
            options={ACTIVE_FILTER_OPTIONS}
            onValueChange={(active) => setFilters({ active })}
          />`,
        ]
      : []),
  ];
  // Kartu HP: status berwarna (enum wajib dengan tones) tampil di baris judul, bukan di rincian.
  const cardBadges = listed.filter((field) => field.tonesConst && field.required);
  const cardDetails = listed.filter((field) => !cardBadges.includes(field));
  const cardHeaderBadges = [
    ...cardBadges.map((field) => displayChild(field, `row.${accessorKey(field)}`)),
    ...(ACTIVE ? ['{!row.isActive && <ToneBadge tone="pending">Nonaktif</ToneBadge>}'] : []),
  ];

  return `// Tabel daftar ${spec.label} (Client Component, memakai components/data-table).
//
// - Pencarian berjalan di browser atas data yang sudah dimuat.${filterable ? '\n// - Filter di panel "Filter" disimpan di URL dan diterapkan di server (queries.ts).' : ""}
// - Layar lebar: tabel. HP (< md): kartu, seluruh kartu bisa diklik.

"use client";

import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { createDataTableColumns, DataTable } from "@/components/data-table/data-table";
${
  filterable
    ? `import {
  DataTableFilters,
  DataTableFilterSelect,
  FILTER_ALL,
  useUrlFilters,
  type FilterOption,
} from "@/components/data-table/data-table-filters";`
    : ""
}
${ACTIVE || listed.some((field) => field.tonesConst) ? 'import { ToneBadge } from "@/components/tone-badge";' : ""}
${displayImports(listed).join("\n")}
${labelImports.length ? `import { ${labelImports.join(", ")} } from "../constants";` : ""}
import type { ${N.singularPascal}Item } from "../queries";
import type { ${N.singularPascal}Filters } from "../schemas";

export type ${N.singularPascal}Row = ${N.singularPascal}Item;

const column = createDataTableColumns<${N.singularPascal}Row>();

const titleColumn = column.accessor("${title.name}", {
  header: ${JSON.stringify(title.label)},
  sortFn: "text",
  cell: ({ row }) => (
    ${ACTIVE ? '<div className="flex items-center gap-2">\n      ' : ""}<Link href={\`${N.route}/\${row.original.id}\`} className="font-medium after:absolute after:inset-0 hover:underline">
      {row.original.${title.name}}
    </Link>${ACTIVE ? `\n      {!row.original.isActive && <ToneBadge tone="pending">Nonaktif</ToneBadge>}\n    </div>` : ""}
  ),
});

${columnDefs}

const openColumn = column.display({
  id: "open",
  header: () => <span className="sr-only">Detail</span>,
  meta: { className: "w-10" },
  cell: () => <ChevronRightIcon className="size-4 text-muted-foreground" />,
});

// Dibuat sekali di luar komponen (wajib stabil untuk TanStack Table v9).
const COLUMNS = column.columns([titleColumn, ${[...columnNames, "openColumn"].join(", ")}]);
const SEARCHABLE = [${searchable.join(", ")}] as const;
${listedEnums
  .map(
    (field) => `
const ${field.upper}_FILTER_OPTIONS: FilterOption[] = [
  { value: FILTER_ALL, label: ${JSON.stringify(`Semua ${field.label.toLowerCase()}`)} },
  ...${field.valuesConst}.map((value) => ({ value, label: ${field.labelsConst}[value] })),
];`,
  )
  .join("\n")}${
    ACTIVE
      ? `

const ACTIVE_FILTER_OPTIONS: FilterOption[] = [
  { value: FILTER_ALL, label: "Semua" },
  { value: "1", label: "Aktif" },
  { value: "0", label: "Nonaktif" },
];`
      : ""
  }

export function ${N.pluralPascal}Table({ rows, filters }: { rows: ${N.singularPascal}Row[]; filters: ${N.singularPascal}Filters }) {
${
  filterable
    ? `  const { setFilters, pending } = useUrlFilters();
  const activeFilterCount = [${filterKeys.map((key) => `filters.${key}`).join(", ")}].filter(Boolean).length;
`
    : "  void filters; // modul ini belum punya filter\n"
}
  return (
    <DataTable
      columns={COLUMNS}
      data={rows}
      searchableColumns={SEARCHABLE}
      searchPlaceholder=${JSON.stringify(`Cari ${title.label.toLowerCase()}`)}
      emptyMessage=${filterable ? `{activeFilterCount > 0 ? "Tidak ada data pada filter ini." : ${JSON.stringify(`Belum ada ${spec.label.toLowerCase()}.`)}}` : JSON.stringify(`Belum ada ${spec.label.toLowerCase()}.`)}
      renderCard={(row) => <${N.singularPascal}Card row={row} />}${
        filterable
          ? `
      activeFilterCount={activeFilterCount}
      pending={pending}
      filters={
        <DataTableFilters
          canReset={activeFilterCount > 0}
          pending={pending}
          onReset={() => setFilters({ ${filterKeys.map((key) => `${key}: undefined`).join(", ")} })}
        >
${filterSelects.join("\n")}
        </DataTableFilters>
      }`
          : ""
      }
    />
  );
}

// Kartu satu data untuk HP (link dibentangkan lewat ::after). Isinya sama dengan kolom tabel.
function ${N.singularPascal}Card({ row }: { row: ${N.singularPascal}Row }) {
  return (
    <div className="relative flex flex-col gap-2 rounded-lg border bg-card p-3 transition-colors hover:bg-muted/50">
      ${cardHeaderBadges.length ? '<div className="flex items-center justify-between gap-2">\n        ' : ""}<Link href={\`${N.route}/\${row.id}\`} className="truncate font-medium after:absolute after:inset-0 hover:underline">
        {row.${title.name}}
      </Link>${
        cardHeaderBadges.length
          ? `\n        <div className="flex shrink-0 items-center gap-1">\n          ${cardHeaderBadges.join("\n          ")}\n        </div>\n      </div>`
          : ""
      }${
        cardDetails.length
          ? `
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t pt-2 text-xs">
${cardDetails
  .map(
    (field) => `        <div className="min-w-0">
          <dt className="text-muted-foreground">${field.label}</dt>
          <dd className="truncate${isNumeric(field) ? " tabular-nums" : ""}">${displayChild(field, `row.${accessorKey(field)}`)}</dd>
        </div>`,
  )
  .join("\n")}
      </dl>`
          : ""
      }
    </div>
  );
}
`;
}
function formFile() {
  const imports = new Set();
  // Susunan dua kolom: textarea selebar baris, isian lain berpasangan kiri-kanan.
  const rows = [];
  for (const field of fields) {
    const last = rows.at(-1);
    if (field.type !== "textarea" && last?.length === 1 && last[0].type !== "textarea") last.push(field);
    else rows.push([field]);
  }
  const besideInput = (field) => rows.find((row) => row.includes(field)).some((other) => other.type !== "boolean");
  const control = (field) => {
    const id = field.name;
    const label = JSON.stringify(field.label);
    const value = `${N.singularCamel}?.${field.name}`;
    const err = `fieldError("${id}")`;
    const req = field.required ? " required" : "";
    const wrap = (inner, className = "") => `<Field data-invalid={!!${err}}${className && ` className="${className}"`}>
          <FieldLabel htmlFor="${id}">${field.label}</FieldLabel>
          ${inner}
          <FieldError>{${err}}</FieldError>
        </Field>`;
    switch (field.type) {
      case "text":
      case "email":
        imports.add('import { TextField } from "@/components/text-field";');
        return `<TextField
          name="${id}"
          label=${label}${field.type === "email" ? '\n          type="email"' : ""}
          defaultValue={${value} ?? ""}
          maxLength={${field.max}}
          autoComplete="off"${req ? "\n          required" : ""}
          error={${err}}
        />`;
      case "textarea":
        imports.add('import { Textarea } from "@/components/ui/textarea";');
        return wrap(
          `<Textarea id="${id}" name="${id}" defaultValue={${value} ?? ""} maxLength={${field.max}}${req} aria-invalid={!!${err}} />`,
          "sm:col-span-2",
        );
      case "phone":
        imports.add('import { PhoneInput } from "@/components/phone-input";');
        return `<PhoneInput name="${id}" label=${label} defaultValue={${value}}${req} error={${err}} />`;
      case "integer":
        imports.add('import { NumberInput } from "@/components/number-input";');
        return wrap(
          `<NumberInput id="${id}" name="${id}" defaultValue={${value}} min={${field.min ?? 0}} thousandSeparator${req} aria-invalid={!!${err}} />`,
        );
      case "money":
        imports.add('import { RupiahInput } from "@/components/rupiah-input";');
        return wrap(`<RupiahInput id="${id}" name="${id}" defaultValue={${value}}${req} aria-invalid={!!${err}} />`);
      case "date":
        imports.add('import { DatePicker } from "@/components/date-picker";');
        return wrap(
          `<DatePicker id="${id}" name="${id}" defaultValue={${value} ?? ""}${req} aria-invalid={!!${err}} />`,
        );
      case "boolean":
        imports.add('import { Checkbox } from "@/components/ui/checkbox";');
        // Di sebelah isian berlabel: turunkan agar sejajar dengan kotak isiannya.
        return `<Field orientation="horizontal"${besideInput(field) ? ' className="sm:mt-7 sm:h-8"' : ""}>
          <Checkbox key={String(${value} ?? false)} id="${id}" name="${id}" defaultChecked={${value} ?? false} />
          <FieldLabel htmlFor="${id}">${field.label}</FieldLabel>
        </Field>`;
      case "enum":
        imports.add('import { OptionSelect } from "@/components/option-select";');
        return wrap(
          `<OptionSelect id="${id}" name="${id}" options={${field.optionsConst}} defaultValue={${value} ?? "${field.required ? field.options[0][0] : ""}"}${req} aria-invalid={!!${err}} />`,
        );
      case "ref":
        imports.add('import { SearchSelect } from "@/components/search-select";');
        return wrap(`<SearchSelect
            id="${id}"
            name="${id}"
            options={${field.optionsProp}}
            defaultValue={${value} ?? ""}
            placeholder={${field.optionsProp}.length ? "Ketik untuk mencari" : ${JSON.stringify(`Belum ada data ${field.label.toLowerCase()}`)}}${req}
            aria-invalid={!!${err}}
          />`);
    }
  };
  const controls = fields.map(control);
  const enumImports = enums.map((field) => field.optionsConst);
  const props = [
    `${N.singularCamel}?: ${N.singularPascal}Item`,
    ...refs.map((field) => `${field.optionsProp}: SelectOption[]`),
  ];
  const propNames = [N.singularCamel, ...refs.map((field) => field.optionsProp)];
  if (refs.length)
    imports.add(
      enums.length
        ? 'import { OptionSelect, type SelectOption } from "@/components/option-select";'
        : 'import type { SelectOption } from "@/components/option-select";',
    );
  const wrapped = fields.some((field) => ["textarea", "integer", "money", "date", "enum", "ref"].includes(field.type));
  const hasBoolean = fields.some((field) => field.type === "boolean");
  const fieldParts = [
    ...(wrapped || hasBoolean ? ["Field"] : []),
    ...(wrapped ? ["FieldError"] : []),
    "FieldGroup",
    ...(wrapped || hasBoolean ? ["FieldLabel"] : []),
  ];
  const fromPath = (line) => line.match(/from "(.*)"/)[1];
  const componentImports = [
    ...imports,
    'import { ButtonCancel, ButtonSave, FormActions } from "@/components/form-buttons";',
    `import { ${fieldParts.join(", ")} } from "@/components/ui/field";`,
  ]
    .filter((line) => !(refs.length && line === 'import { OptionSelect } from "@/components/option-select";'))
    .sort((a, b) => fromPath(a).localeCompare(fromPath(b)));

  return `// Form tambah (tanpa \`${N.singularCamel}\`) dan ubah (dengan \`${N.singularCamel}\`) ${spec.label.toLowerCase()}.
// onSubmit + startTransition, bukan <form action>: isian tidak hilang saat validasi gagal
// (penjelasan di features/users/components/user-create-form.tsx).

"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, type FormEvent } from "react";
${componentImports.join("\n")}
import { useActionResult } from "@/hooks/use-action-result";
import { notify } from "@/lib/notify";
import { create${N.singularPascal}, update${N.singularPascal} } from "../actions";
${enumImports.length ? `import { ${enumImports.join(", ")} } from "../constants";` : ""}
import type { ${N.singularPascal}Item } from "../queries";

export function ${N.singularPascal}Form({ ${propNames.join(", ")} }: { ${props.join("; ")} }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(${N.singularCamel} ? update${N.singularPascal} : create${N.singularPascal}, undefined);

  const error = state && !state.success ? state : undefined;
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  useActionResult(state, (result) => {
    if (!result.success) {
      if (!result.fieldErrors) notify.error(result.message);
      return;
    }
    if (${N.singularCamel}) {
      notify.success("Perubahan disimpan.");
      return;
    }
    notify.success(${JSON.stringify(`${spec.label} ditambahkan.`)}, {
      action: { label: "Lihat detail", onClick: () => router.push(\`${N.route}/\${result.data.id}\`) },
    });
    router.push("${N.route}");
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit}>
      {${N.singularCamel} && <input type="hidden" name="id" value={${N.singularCamel}.id} />}
      {/* HP satu kolom; tablet & desktop dua kolom, urutan Tab kiri → kanan → baris berikutnya. */}
      <FieldGroup className="sm:grid sm:grid-cols-2 sm:items-start">
        ${controls.join("\n        ")}

        <FormActions>
          {!${N.singularCamel} && <ButtonCancel href="${N.route}" />}
          <ButtonSave pending={pending}>{${N.singularCamel} ? "Simpan perubahan" : "Simpan"}</ButtonSave>
        </FormActions>
      </FieldGroup>
    </form>
  );
}
`;
}

function rowActionsFile() {
  const name = `${N.singularCamel}.${title.name}`;
  return `// Tombol ${ACTIVE ? "Nonaktifkan/Aktifkan dan " : ""}Hapus di halaman detail ${spec.label.toLowerCase()}. Meminta konfirmasi
// lewat ActionDialog (components/action-dialog.tsx); hasilnya tampil sebagai toast.

"use client";

import { useRouter } from "next/navigation";
import { ActionDialog } from "@/components/action-dialog";
import { delete${N.singularPascal}${ACTIVE ? `, set${N.singularPascal}Active` : ""} } from "../actions";
import type { ${N.singularPascal}Item } from "../queries";

// Hapus permanen. Ditolak server bila data masih dipakai data lain.
export function ${N.singularPascal}DeleteAction({ ${N.singularCamel} }: { ${N.singularCamel}: ${N.singularPascal}Item }) {
  const router = useRouter();
  return (
    <ActionDialog
      label="Hapus"
      variant="destructive"
      title={\`Hapus \${${name}}?\`}
      description="Data dihapus permanen dan tidak bisa dikembalikan."
      confirmLabel="Hapus permanen"
      successMessage=${JSON.stringify(`${spec.label} dihapus.`)}
      onConfirm={() => delete${N.singularPascal}(${N.singularCamel}.id)}
      onSuccess={() => router.push("${N.route}")}
    />
  );
}
${
  ACTIVE
    ? `
export function ${N.singularPascal}ActiveAction({ ${N.singularCamel} }: { ${N.singularCamel}: ${N.singularPascal}Item }) {
  const active = ${N.singularCamel}.isActive;
  return (
    <ActionDialog
      label={active ? "Nonaktifkan" : "Aktifkan"}
      variant="outline"
      title={active ? \`Nonaktifkan \${${name}}?\` : \`Aktifkan \${${name}}?\`}
      description={
        active
          ? "Data tidak muncul lagi di pilihan saat membuat data baru. Riwayat yang sudah ada tetap utuh."
          : "Data muncul kembali di pilihan."
      }
      confirmLabel={active ? "Nonaktifkan" : "Aktifkan"}
      successMessage={active ? ${JSON.stringify(`${spec.label} dinonaktifkan.`)} : ${JSON.stringify(`${spec.label} diaktifkan.`)}}
      onConfirm={() => set${N.singularPascal}Active(${N.singularCamel}.id, !active)}
    />
  );
}
`
    : ""
}`;
}
// Pemeriksa akses halaman: multi tenant memakai requireTenant (tenantId dari sesi).
function access(permission) {
  return MULTI
    ? `await requireTenant("${N.singularKebab}:${permission}")`
    : `await requirePermission("${N.singularKebab}:${permission}")`;
}
function accessImport() {
  return MULTI
    ? 'import { requireTenant } from "@/lib/auth/dal";'
    : 'import { requirePermission } from "@/lib/auth/dal";';
}

function listPageFile() {
  return `// Halaman ${N.route}: daftar ${spec.label.toLowerCase()} dengan pencarian${enums.length || ACTIVE ? " dan filter" : ""}.
// Judul statis di luar <Suspense> (langsung tampil saat menu diklik); bagian yang membaca
// cookie, searchParams, dan database ada di dalamnya. Pola sama dengan app/(app)/users/page.tsx.

import type { Metadata } from "next";
import { Suspense } from "react";
import { AddButton } from "@/components/add-button";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ${N.pluralPascal}Table } from "@/features/${N.kebab}/components/${N.kebab}-table";
import { list${N.pluralPascal} } from "@/features/${N.kebab}/queries";
import { parse${N.singularPascal}Filters } from "@/features/${N.kebab}/schemas";
${accessImport()}
import { can } from "@/lib/auth/permissions";

export const metadata: Metadata = {
  title: ${JSON.stringify(spec.label)},
};

export default function ${N.pluralPascal}Page({ searchParams }: PageProps<"${N.route}">) {
  return (
    <>
      <PageHeader
        title=${JSON.stringify(spec.label)}
        description=${JSON.stringify(spec.description)}
        action={
          <Suspense fallback={null}>
            <AddAction />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <${N.pluralPascal}Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// Tombol Tambah hanya untuk yang boleh mengelola.
async function AddAction() {
  const actor = ${access("view")};
  if (!can(actor, "${N.singularKebab}:manage")) return null;
  return <AddButton href="${N.route}/new" />;
}

async function ${N.pluralPascal}Content({ searchParams }: Pick<PageProps<"${N.route}">, "searchParams">) {
  ${MULTI ? "const actor = " : ""}${access("view")};
  const filters = parse${N.singularPascal}Filters(await searchParams);
  const rows = await list${N.pluralPascal}(${MULTI ? "actor.tenantId, " : ""}filters);
  return <${N.pluralPascal}Table rows={rows} filters={filters} />;
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-full max-w-sm" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
`;
}
// `current` = nama variabel data yang sedang diubah: rujukan ke data nonaktif tetap ada di pilihan.
function optionsLoad(indent, current) {
  if (!refs.length) return "";
  const calls = refs.map((field) => {
    const args = [MULTI ? "actor.tenantId" : "", field.refActive && current ? `${current}.${field.name}` : ""];
    return `${field.optionsFn}(${args.filter(Boolean).join(", ")})`;
  });
  return `${indent}const [${refs.map((field) => field.optionsProp).join(", ")}] = await Promise.all([${calls.join(", ")}]);\n`;
}
function optionProps() {
  return refs.map((field) => ` ${field.optionsProp}={${field.optionsProp}}`).join("");
}

function newPageFile() {
  return `// Halaman ${N.route}/new: tambah ${spec.label.toLowerCase()} (permission ${N.singularKebab}:manage).

import type { Metadata } from "next";
import { Suspense } from "react";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ${N.singularPascal}Form } from "@/features/${N.kebab}/components/${N.singularKebab}-form";
${refs.length ? `import { ${refs.map((field) => field.optionsFn).join(", ")} } from "@/features/${N.kebab}/queries";` : ""}
${accessImport()}

export const metadata: Metadata = {
  title: ${JSON.stringify(`Tambah ${spec.label}`)},
};

export default function New${N.singularPascal}Page() {
  return (
    <>
      <PageHeader title=${JSON.stringify(`Tambah ${spec.label.toLowerCase()}`)} description=${JSON.stringify(spec.description)} />
      <Card>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <New${N.singularPascal}Content />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function New${N.singularPascal}Content() {
  ${MULTI && refs.length ? "const actor = " : ""}${access("manage")};
${optionsLoad("  ")}  return (
    <FreshOnVisit>
      <${N.singularPascal}Form${optionProps()} />
    </FreshOnVisit>
  );
}
`;
}

function detailPageFile() {
  const all = docField ? [docField, ...fields] : fields;
  const labelImports = enums.flatMap((field) => [field.labelsConst, field.tonesConst].filter(Boolean)).sort();
  const v = N.singularCamel;
  const readOnly = all
    .map(
      (field) =>
        `            <DetailItem label=${JSON.stringify(field.label)}${field.type === "textarea" ? " wide" : ""}>${displayChild(field, `${v}.${field.type === "ref" ? field.labelKey : field.name}`)}</DetailItem>`,
    )
    .join("\n");
  const actionImports = [
    `${N.singularPascal}DeleteAction`,
    ...(ACTIVE ? [`${N.singularPascal}ActiveAction`] : []),
  ].sort();
  return `// Halaman ${N.route}/[id]: detail, ubah${ACTIVE ? ", nonaktifkan/aktifkan" : ""}, dan hapus permanen ${spec.label.toLowerCase()}.
// Tanpa permission ${N.singularKebab}:manage: tampilan baca saja. Kartu Riwayat (RecordHistory)
// menampilkan pembuat dan pengubah terakhir; pengguna nonaktif diberi tanda.
// [id] adalah dynamic segment: dengan cacheComponents aksesnya wajib di dalam <Suspense>.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionCard } from "@/components/action-card";
import { DetailItem, DetailList } from "@/components/detail-list";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PageHeader } from "@/components/layout/page-header";
${ACTIVE || enums.some((field) => field.tonesConst) ? 'import { ToneBadge } from "@/components/tone-badge";\n' : ""}import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RecordHistory } from "@/components/record-history";
import { Skeleton } from "@/components/ui/skeleton";
import { ${actionImports.join(", ")} } from "@/features/${N.kebab}/components/${N.singularKebab}-actions";
import { ${N.singularPascal}Form } from "@/features/${N.kebab}/components/${N.singularKebab}-form";
${labelImports.length ? `import { ${labelImports.join(", ")} } from "@/features/${N.kebab}/constants";` : ""}
import { get${N.singularPascal}${refs.length ? `, ${refs.map((field) => field.optionsFn).join(", ")}` : ""} } from "@/features/${N.kebab}/queries";
${accessImport()}
import { can } from "@/lib/auth/permissions";
${displayImports(all).join("\n")}

export const metadata: Metadata = {
  title: ${JSON.stringify(`Detail ${spec.label}`)},
};

export default function ${N.singularPascal}DetailPage({ params }: PageProps<"${N.route}/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      {params.then(({ id }) => (
        <${N.singularPascal}DetailContent id={id} />
      ))}
    </Suspense>
  );
}

async function ${N.singularPascal}DetailContent({ id }: { id: string }) {
  const actor = ${access("view")};
  const canManage = can(actor, "${N.singularKebab}:manage");

  const ${v} = await get${N.singularPascal}(${MULTI ? "actor.tenantId, " : ""}id);
  if (!${v}) notFound();

  const header = (
    <PageHeader
      title={${v}.${title.name}}${doc ? `\n      description={${v}.number}` : ""}${ACTIVE ? `\n      badge={${v}.isActive ? undefined : <ToneBadge tone="pending">Nonaktif</ToneBadge>}` : ""}
    />
  );

  if (!canManage) {
    return (
      <>
        {header}
        <Card>
          <CardContent>
            <DetailList>
${readOnly}
            </DetailList>
          </CardContent>
        </Card>
        <RecordHistory record={${v}} />
      </>
    );
  }

${optionsLoad("  ", v)}  return (
    <>
      {header}
      <Card>
        <CardHeader>
          <CardTitle>${JSON.stringify(`Data ${spec.label.toLowerCase()}`).slice(1, -1)}</CardTitle>
        </CardHeader>
        <CardContent>
          <FreshOnVisit>
            <${N.singularPascal}Form ${v}={${v}}${optionProps()} />
          </FreshOnVisit>
        </CardContent>
      </Card>
      <RecordHistory record={${v}} />${
        ACTIVE
          ? `
      <ActionCard title="Status" description="Data nonaktif tidak muncul di pilihan saat membuat data baru; riwayat tetap utuh.">
        <${N.singularPascal}ActiveAction ${v}={${v}} />
      </ActionCard>`
          : ""
      }
      <ActionCard
        title="Hapus"
        description="Hapus permanen, hanya bila data tidak dipakai di data lain${ACTIVE ? " (bila sudah dipakai, nonaktifkan saja)" : ""}."
      >
        <${N.singularPascal}DeleteAction ${v}={${v}} />
      </ActionCard>
    </>
  );
}

function DetailSkeleton() {
  return (
    <>
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-96 w-full" />
    </>
  );
}
`;
}
// ===========================================================================
// Perubahan berkas bersama
// ===========================================================================

function schemaEdit(text) {
  const needed = new Set(["varchar"]);
  for (const field of fields) {
    if (field.type === "integer") needed.add("integer");
    if (field.type === "money") needed.add("bigint");
    if (field.type === "date") needed.add("date");
    if (field.type === "boolean") needed.add("boolean");
    if (field.type === "enum") needed.add("check");
  }
  if (ACTIVE) needed.add("boolean");
  if (MULTI || refs.length) needed.add("index");
  if (uniques.length || doc) needed.add("uniqueIndex");

  // Impor pg-core: tambahkan yang belum ada; yang bertanda [multi-tenant] dijadikan tetap.
  const importMatch = text.match(/import \{\n([\s\S]*?)\n\} from "drizzle-orm\/pg-core";/);
  if (!importMatch) fail(`${SCHEMA}: blok import dari "drizzle-orm/pg-core" tidak ditemukan.`);
  const entries = importMatch[1]
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const byName = new Map(entries.map((line) => [line.replace(/,.*$/, "").replace(/^type /, ""), line]));
  for (const name of needed) byName.set(name, `${name},`);
  const sortKey = (line) => line.replace(/^type /, "").toLowerCase();
  const importBlock = `import {\n${[...byName.values()]
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
    .map((line) => `  ${line}`)
    .join("\n")}\n} from "drizzle-orm/pg-core";`;
  let next = text.replace(importMatch[0], importBlock);

  const column = (field) => {
    let code;
    switch (field.type) {
      case "integer":
        code = `integer("${field.column}")`;
        break;
      case "money":
        code = `bigint("${field.column}", { mode: "number" })`;
        break;
      case "date":
        code = `date("${field.column}", { mode: "string" })`;
        break;
      case "boolean":
        return `boolean("${field.column}").notNull().default(false)`;
      case "enum":
        code = `varchar("${field.column}", { length: 30 })`;
        break;
      case "ref":
        // RESTRICT: data rujukan yang masih dipakai tidak bisa dihapus.
        code = `varchar("${field.column}", { length: 36 }).references(() => ${field.refVar}.id, { onDelete: "restrict" })`;
        break;
      default:
        code = `varchar("${field.column}", { length: ${field.max} })`;
    }
    return field.required ? `${code}.notNull()` : code;
  };
  const comment = (field) => {
    if (field.type === "money") return "    // Rupiah bulat (bigint), bukan float.\n";
    if (field.type === "enum")
      return `    // Nilai: features/${N.kebab}/constants.ts (${field.valuesConst}), dijaga CHECK di bawah.\n`;
    return "";
  };
  const constraints = [
    ...(MULTI ? [`index("idx_${N.table}_tenant_id").on(t.tenantId)`] : []),
    // Nomor dokumen unik per usaha/aplikasi.
    ...(doc
      ? [
          MULTI
            ? `uniqueIndex("uq_${N.table}_tenant_id_number").on(t.tenantId, t.number)`
            : `uniqueIndex("uq_${N.table}_number").on(t.number)`,
        ]
      : []),
    ...uniques.map((field) =>
      MULTI
        ? `uniqueIndex("uq_${N.table}_tenant_id_${field.column}").on(t.tenantId, t.${field.name})`
        : `uniqueIndex("uq_${N.table}_${field.column}").on(t.${field.name})`,
    ),
    ...refs.map((field) => `index("idx_${N.table}_${field.column}").on(t.${field.name})`),
    ...enums.map(
      (field) =>
        `check("ck_${N.table}_${field.column}", sql\`\${t.${field.name}} IN (${field.options.map(([value]) => `'${value}'`).join(", ")})\`)`,
    ),
  ];
  const table = `
// ---------------------------------------------------------------------------
// ${spec.label} (dibuat oleh pnpm gen:feature)
// ---------------------------------------------------------------------------

export const ${N.tableVar} = pgTable(
  "${N.table}",
  {
    id: id(),
${MULTI ? "    tenantId: tenantColumn(),\n" : ""}${doc ? `    // ${doc.prefix}-${doc.reset === "monthly" ? "2026-12" : "2026"}-0001, diisi lib/document-number.ts (reset ${doc.reset === "monthly" ? "bulanan" : "tahunan"}).\n    number: varchar("number", { length: 30 }).notNull(),\n` : ""}${fields.map((field) => `${comment(field)}    ${field.name}: ${column(field)},`).join("\n")}${ACTIVE ? '\n    // false = dinonaktifkan: tidak muncul di pilihan modul lain, riwayat tetap utuh.\n    isActive: boolean("is_active").notNull().default(true),' : ""}
    ...auditColumns(),
  },${constraints.length ? `\n  (t) => [\n${constraints.map((line) => `    ${line},`).join("\n")}\n  ],` : ""}
);
`;
  next = `${next.replace(/\n*$/, "\n")}${table}`;
  return next;
}

function permissionsEdit(text) {
  let next = insertAt(text, "src/lib/auth/permissions.ts", "gen:permissions", [
    `"${N.singularKebab}:view", // melihat daftar & detail ${spec.label.toLowerCase()}`,
    `"${N.singularKebab}:manage", // tambah, ubah, ${ACTIVE ? "nonaktifkan, " : ""}hapus ${spec.label.toLowerCase()}`,
  ]);
  next = insertAt(next, "src/lib/auth/permissions.ts", "gen:admin-permissions", [
    `"${N.singularKebab}:view",`,
    `"${N.singularKebab}:manage",`,
  ]);
  const userPermissions = {
    none: [],
    view: [`"${N.singularKebab}:view",`],
    manage: [`"${N.singularKebab}:view",`, `"${N.singularKebab}:manage",`],
  }[userAccess];
  if (userPermissions.length)
    next = insertAt(next, "src/lib/auth/permissions.ts", "gen:user-permissions", userPermissions);
  return next;
}

function auditConstantsEdit(text) {
  const path = "src/features/audit/constants.ts";
  const lower = spec.label.toLowerCase();
  let next = insertAt(text, path, "gen:audit-categories", [`"${N.singularUpper}",`]);
  next = insertAt(next, path, "gen:audit-category-labels", [`${N.singularUpper}: ${JSON.stringify(spec.label)},`]);
  const labels = {
    CREATED: ["Tambah", "success"],
    UPDATED: ["Ubah", "active"],
    DELETED: ["Hapus", "danger"],
    ACTIVATED: ["Aktifkan", "success"],
    DEACTIVATED: ["Nonaktifkan", "warning"],
  };
  return insertAt(
    next,
    path,
    "gen:audit-action-labels",
    AUDIT_SUFFIXES.map(
      (suffix) =>
        `${N.singularUpper}_${suffix}: { label: ${JSON.stringify(`${labels[suffix][0]} ${lower}`)}, category: "${N.singularUpper}", tone: "${labels[suffix][1]}" },`,
    ),
  );
}

function navEdit(text) {
  const path = "src/components/layout/nav-config.ts";
  const importedIcons = [...text.matchAll(/import \{([^}]*)\} from "lucide-react"/g)].flatMap((match) =>
    match[1].split(",").map((name) => name.trim()),
  );
  let next = importedIcons.includes(icon)
    ? text
    : insertAt(text, path, "gen:menu-icons", [`import { ${icon} } from "lucide-react";`]);
  next = insertAt(next, path, "gen:menu-items", [
    "{",
    `  title: ${JSON.stringify(spec.label)},`,
    `  description: ${JSON.stringify(spec.description)},`,
    `  href: "${N.route}",`,
    `  icon: ${icon},`,
    ...(spec.keywords?.length ? [`  keywords: ${JSON.stringify(spec.keywords)},`] : []),
    `  permission: "${N.singularKebab}:view",`,
    "},",
  ]);
  const key = /^[a-z][a-zA-Z0-9]*$/.test(N.kebab) ? N.kebab : `"${N.kebab}"`;
  return insertAt(next, path, "gen:segment-labels", [`${key}: ${JSON.stringify(spec.label)},`]);
}

// Sisipkan baris-baris tepat di atas baris penanda `// [<anchor>]`, dengan indentasi penanda.
// ---------------------------------------------------------------------------
// Mode starter: gabungkan versi single & multi menjadi satu berkas berpenanda
// ---------------------------------------------------------------------------

// Kedua versi diformat Prettier dulu agar hanya baris yang benar-benar berbeda yang ditandai.
async function mergeModes(single, multi) {
  const prettier = await import(pathToFileURL(join(ROOT, "node_modules/prettier/index.mjs")).href);
  const format = async (path, text) =>
    prettier.format(text, { ...(await prettier.resolveConfig(join(ROOT, path))), filepath: join(ROOT, path) });
  const merged = new Map();
  for (const [path, multiText] of multi) {
    const [a, b] = await Promise.all([format(path, single.get(path)), format(path, multiText)]);
    merged.set(path, a === b ? b : mergeText(a, b));
  }
  return merged;
}

// Baris khusus multi: `kode // [multi-tenant]` (satu baris) atau blok
// [multi-tenant:start]/[multi-tenant:end]; baris khusus single: `// [single-tenant] kode`.
function mergeText(single, multi) {
  const ops = diffLines(single.split("\n"), multi.split("\n"));
  const out = [];
  for (let k = 0; k < ops.length;) {
    if (ops[k][0] === "=") {
      out.push(ops[k++][1]);
      continue;
    }
    const multiOnly = [];
    const singleOnly = [];
    while (k < ops.length && ops[k][0] !== "=") (ops[k][0] === "m" ? multiOnly : singleOnly).push(ops[k++][1]);
    const code = multiOnly.filter((line) => line.trim() !== "");
    const indentOf = (line) => line.match(/^\s*/)[0];
    // Penanda ujung baris hanya bila Prettier pasti membiarkannya di baris itu (bukan setelah `{`).
    if (code.length === 1 && multiOnly.length === 1 && !/^\s*\/\//.test(code[0]) && /[;,)]$/.test(code[0])) {
      out.push(`${code[0]} // [multi-tenant]`);
    } else if (code.length > 0) {
      const indent = indentOf(code[0]);
      out.push(`${indent}// [multi-tenant:start]`, ...multiOnly, `${indent}// [multi-tenant:end]`);
    } else {
      out.push(...multiOnly);
    }
    for (const line of singleOnly) {
      if (line.trim() !== "") out.push(`${indentOf(line)}// [single-tenant] ${line.trim()}`);
    }
  }
  return out.join("\n");
}

// Diff baris (LCS): "=" sama, "s" hanya di single, "m" hanya di multi.
function diffLines(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      ops.push(["=", a[i++]]);
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push(["s", a[i++]]);
    else ops.push(["m", b[j++]]);
  }
  while (i < a.length) ops.push(["s", a[i++]]);
  while (j < b.length) ops.push(["m", b[j++]]);
  return ops;
}

function insertAt(text, path, anchor, lines) {
  const marker = `[${anchor}]`;
  const all = text.split("\n");
  const index = all.findIndex((line) => line.includes(marker));
  if (index === -1)
    fail(`${path}: penanda "// ${marker}" tidak ditemukan. Kembalikan baris itu (lihat docs/GENERATOR.md).`);
  const indent = all[index].match(/^\s*/)[0];
  all.splice(index, 0, ...lines.map((line) => `${indent}${line}`));
  return all.join("\n");
}

// ===========================================================================
// Utilitas
// ===========================================================================

function names(kebab, singularOverride) {
  const singularKebab = singularOverride ?? singularize(kebab);
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(singularKebab)) fail('`singular` wajib kebab-case, mis. "product".');
  if (singularKebab === kebab)
    fail(
      'Bentuk tunggal sama dengan `name`; isi `singular` secara eksplisit (mis. name "staff", singular "staff-member").',
    );
  return {
    kebab,
    route: `/${kebab}`,
    table: kebab.replace(/-/g, "_"),
    tableVar: toCamel(kebab),
    pluralPascal: toPascal(toCamel(kebab)),
    singularKebab,
    singularCamel: toCamel(singularKebab),
    singularPascal: toPascal(toCamel(singularKebab)),
    singularUpper: singularKebab.replace(/-/g, "_").toUpperCase(),
  };
}

function singularize(kebab) {
  const parts = kebab.split("-");
  const last = parts.pop();
  let single = last;
  if (/ies$/.test(last)) single = last.replace(/ies$/, "y");
  else if (/(ses|xes|zes|ches|shes)$/.test(last)) single = last.replace(/es$/, "");
  else if (/s$/.test(last) && !/ss$/.test(last)) single = last.replace(/s$/, "");
  return [...parts, single].join("-");
}

function toCamel(kebab) {
  return kebab.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase());
}

function toPascal(camel) {
  return camel[0].toUpperCase() + camel.slice(1);
}

function toSnake(camel) {
  return camel.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

// Isi pgTable(...) milik `export const <name> = pgTable(`, sampai `);` penutupnya.
function tableBlock(text, name) {
  const start = text.indexOf(`export const ${name} = pgTable(`);
  if (start === -1) return null;
  const end = text.indexOf("\n);", start);
  return end === -1 ? null : text.slice(start, end);
}

// Menjalankan CLI dari node_modules lewat node (tanpa shell), supaya path berisi tanda
// kurung seperti "src/app/(app)/..." aman di Windows.
function runTool(bin, args) {
  execFileSync(process.execPath, [join(ROOT, bin), ...args], { cwd: ROOT, stdio: "inherit" });
}

// Berkas hasil `pnpm gen:feature --example > x.json` di Windows PowerShell 5.1 bisa berupa UTF-16
// atau UTF-8 ber-BOM; keduanya diterima.
function readSpec(path) {
  if (!existsSync(path)) fail(`Berkas spesifikasi ${path} tidak ditemukan.`);
  const buffer = readFileSync(path);
  const text = buffer[0] === 0xff && buffer[1] === 0xfe ? buffer.toString("utf16le") : buffer.toString("utf8");
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    fail(`Berkas spesifikasi bukan JSON yang valid: ${error.message}`);
  }
}

function warn(message) {
  console.warn(`PERINGATAN: ${message}`);
}

function fail(message) {
  console.error(`Gagal: ${message}`);
  process.exit(1);
}
