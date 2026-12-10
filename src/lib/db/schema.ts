// Schema Drizzle = sumber kebenaran struktur database. Dari file ini
// drizzle-kit membuat file migration di database/migrations (pnpm db:generate),
// dan Drizzle memberi tipe otomatis untuk setiap query.
//
// Aturan penamaan tabel, kolom, index, dan penghapusan: docs/CONVENTIONS.md.
// Ringkasnya:
// - Tabel snake_case jamak; kolom snake_case di DB, camelCase di Drizzle.
// - Foreign key = <nama_tabel_tunggal>_id (user_id). Kolom pelaku standar
//   created_by / updated_by (tanpa _id) berisi id user.
// - Index idx_<tabel>_<kolom>, unique uq_<tabel>_<kolom>, check ck_<tabel>_<nama>.
// - Tabel bisnis memakai auditColumns().
// - Hapus = hapus permanen (tanpa soft delete). Foreign key RESTRICT: data yang
//   masih dirujuk tabel lain ditolak database saat dihapus (isForeignKeyViolation
//   di lib/db). Data master yang sudah dipakai dinonaktifkan (is_active), bukan dihapus.
//
// Catatan: file ini dibaca drizzle-kit di luar Next.js, jadi JANGAN memakai
// alias "@/" di sini (pakai import relatif).
//
// Referensi:
// - https://orm.drizzle.team/docs/sql-schema-declaration
// - https://orm.drizzle.team/docs/indexes-constraints

import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  smallint, // [multi-tenant]
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { ROLES } from "../auth/roles";

// ---------------------------------------------------------------------------
// Helper kolom
// ---------------------------------------------------------------------------

// Kolom id bertipe VARCHAR(36) berisi UUID. UUID dibuat di sisi aplikasi
// dengan crypto.randomUUID() yang sudah tersedia di Node.js.
const id = () =>
  varchar("id", { length: 36 })
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

// Semua waktu memakai "timestamp with time zone". TIMESTAMP biasa tidak
// menyimpan zona waktu, sehingga jam 09:00 WIB dan 09:00 WITA terbaca sama.
const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

const createdAt = () => timestamptz("created_at").notNull().defaultNow();

// Referensi ke users.id. Memakai AnyPgColumn agar tabel users boleh merujuk
// dirinya sendiri (created_by dst) tanpa error tipe sirkular.
const userRef = (name: string) =>
  varchar(name, { length: 36 }).references((): AnyPgColumn => users.id, { onDelete: "restrict" });

// Kolom standar SEMUA tabel bisnis (docs/CONVENTIONS.md, bagian "Kolom standar").
// Tabel log/sesi/notifikasi tidak memakainya.
const auditColumns = () => ({
  createdAt: createdAt(),
  // DEFAULT di SQL hanya terisi saat INSERT. $onUpdate membuat Drizzle
  // mengisi ulang kolom ini di setiap UPDATE.
  updatedAt: timestamptz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  createdBy: userRef("created_by"),
  updatedBy: userRef("updated_by"),
});

// ---------------------------------------------------------------------------
// Pengguna & sesi
// ---------------------------------------------------------------------------

// Satu user = satu role (kolom role, tanpa tabel roles). Daftar role ada di
// lib/auth/roles.ts; CHECK constraint di bawah dibuat dari daftar yang sama.
export const users = pgTable(
  "users",
  {
    id: id(),
    fullName: varchar("full_name", { length: 100 }).notNull(),
    email: varchar("email", { length: 100 }).notNull(),
    phoneNumber: varchar("phone_number", { length: 20 }),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    role: varchar("role", { length: 20 }).notNull().default("USER"),
    // false = dinonaktifkan (tidak bisa login, nama tetap tampil di riwayat dengan
    // tanda nonaktif). Pengguna tidak pernah dihapus: created_by dan audit log merujuknya.
    isActive: boolean("is_active").notNull().default(true),
    // true = password masih sementara (baru dibuat/di-reset admin), user wajib
    // menggantinya sebelum bisa memakai aplikasi.
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    // Disimpan juga di cookie session. Setiap password diganti/di-reset, angka
    // ini dinaikkan sehingga semua session lama (di HP/laptop lain) tidak
    // berlaku lagi. Lihat lib/auth/dal.ts.
    sessionVersion: integer("session_version").notNull().default(0),
    // [multi-tenant:start]
    // Usaha tempat user bekerja. Kosong untuk SUPERADMIN (admin platform).
    tenantId: varchar("tenant_id", { length: 36 }).references((): AnyPgColumn => tenants.id, { onDelete: "restrict" }),
    // [multi-tenant:end]
    ...auditColumns(),
  },
  (t) => [
    index("idx_users_tenant_id").on(t.tenantId), // [multi-tenant]
    uniqueIndex("uq_users_email").on(t.email),
    // Hanya boleh ada SATU akun Superadmin. Dijaga di database (bukan hanya di
    // skrip) supaya tidak bisa terbentuk dua akun lewat jalur mana pun.
    uniqueIndex("uq_users_role_superadmin")
      .on(t.role)
      .where(sql`${t.role} = 'SUPERADMIN'`),
    check("ck_users_role", sql.raw(`"role" IN (${ROLES.map((role) => `'${role}'`).join(", ")})`)),
    // [multi-tenant:start]
    // SUPERADMIN tidak boleh terikat usaha. ADMIN/USER tanpa usaha ditolak saat login
    // (lib/auth/tenant-context.ts).
    check("ck_users_platform_tenant", sql`NOT (${t.role} = 'SUPERADMIN' AND ${t.tenantId} IS NOT NULL)`),
    // [multi-tenant:end]
  ],
);

// [multi-tenant:start]
// ---------------------------------------------------------------------------
// Usaha (tenant): hanya mode multi tenant (docs/MULTI-TENANT.md)
// ---------------------------------------------------------------------------

// Satu baris = satu perusahaan/usaha pelanggan. Pengguna usaha ditautkan lewat
// users.tenant_id; tabel bisnis menautkan lewat tenantColumn() di bawah.
export const tenants = pgTable(
  "tenants",
  {
    id: id(),
    name: varchar("name", { length: 100 }).notNull(),
    // Jenis usaha bebas, mis. "Toko kelontong" (tampil di kartu usaha).
    businessType: varchar("business_type", { length: 100 }),
    address: varchar("address", { length: 255 }),
    phoneNumber: varchar("phone_number", { length: 20 }),
    // false = dinonaktifkan (pengguna usaha ini tidak bisa login, data tetap ada).
    // Usaha tidak dihapus lewat aplikasi; bila benar-benar perlu, langsung di database.
    isActive: boolean("is_active").notNull().default(true),
    // Akhir masa gratis/langganan (docs/MULTI-TENANT.md bagian 7). Diisi saat usaha
    // dibuat (= sekarang + masa gratis dari Pengaturan) dan setiap tagihan lunas.
    // DEFAULT di SQL hanya untuk usaha yang sudah ada saat kolom ini ditambahkan.
    subscriptionUntil: timestamptz("subscription_until")
      .notNull()
      .default(sql`now() + interval '30 days'`),
    // Kunci pengingat terakhir yang dikirim cron (features/subscriptions/reminders.ts),
    // agar pengingat yang sama tidak terkirim dua kali.
    lastReminderKey: varchar("last_reminder_key", { length: 30 }),
    ...auditColumns(),
  },
  (t) => [uniqueIndex("uq_tenants_name").on(t.name)],
);

// Kolom penanda pemilik data untuk SETIAP tabel bisnis di mode multi tenant:
//
//     export const products = pgTable("products", {
//       id: id(),
//       tenantId: tenantColumn(),
//       ...
//     }, (t) => [index("idx_products_tenant_id").on(t.tenantId)]);
//
// Query & action tabel itu wajib memakai tenantId dari requireTenant()
// (lib/auth/dal.ts), tidak pernah dari input browser.
export const tenantColumn = () =>
  varchar("tenant_id", { length: 36 })
    .notNull()
    .references(() => tenants.id, { onDelete: "restrict" });

// ---------------------------------------------------------------------------
// Langganan & penagihan per usaha (docs/MULTI-TENANT.md bagian 7)
// ---------------------------------------------------------------------------

// Uang disimpan sebagai bigint dalam RUPIAH bulat (bukan float, bukan sen).
const rupiah = (name: string) => bigint(name, { mode: "number" });

// Satu baris saja (id = "default"): kontak admin platform, gambar QRIS statis,
// masa gratis, diskon paket. Dibuat saat pertama kali disimpan di
// menu Pengaturan; sebelum itu kode memakai nilai bawaan (lib/platform-settings.ts).
// Rekening bank ada di payment_bank_accounts (boleh lebih dari satu).
export const platformSettings = pgTable("platform_settings", {
  id: varchar("id", { length: 36 }).primaryKey(),
  // Nomor WhatsApp admin platform (62...), tujuan kabar klaim pembayaran.
  adminPhone: varchar("admin_phone", { length: 20 }),
  // Key gambar QRIS statis di lib/storage.ts; null = belum diunggah.
  qrisImageKey: varchar("qris_image_key", { length: 255 }),
  freeDays: integer("free_days").notNull().default(30),
  // Diskon (%) paket 6 bulan & 1 tahun dibanding harga per bulan; harga paket di
  // subscription_plans dihitung dari harga 1 bulan + diskon ini (pricing.ts).
  discount6: integer("discount_6").notNull().default(10),
  discount12: integer("discount_12").notNull().default(20),
  updatedAt: timestamptz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// Rekening bank tujuan transfer langganan: boleh banyak. Nomor disimpan angka
// saja; strip mengikuti pola bank saat ditampilkan (lib/bank.ts).
export const paymentBankAccounts = pgTable("payment_bank_accounts", {
  id: id(),
  bankName: varchar("bank_name", { length: 50 }).notNull(),
  accountNumber: varchar("account_number", { length: 50 }).notNull(),
  accountName: varchar("account_name", { length: 100 }).notNull(),
  createdAt: createdAt(),
});

// Harga standar: total per periode (1, 6, 12 bulan). 0 = belum dijual.
export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: id(),
    months: smallint("months").notNull(),
    price: rupiah("price").notNull().default(0),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex("uq_subscription_plans_months").on(t.months)],
);

// Harga khusus per usaha (hasil negosiasi), menggantikan harga standar.
export const tenantPlanPrices = pgTable(
  "tenant_plan_prices",
  {
    id: id(),
    tenantId: tenantColumn(),
    months: smallint("months").notNull(),
    price: rupiah("price").notNull(),
    note: varchar("note", { length: 255 }),
    createdAt: createdAt(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex("uq_tenant_plan_prices_tenant_id_months").on(t.tenantId, t.months)],
);

// Tagihan: satu baris per periode bayar. Harga = SNAPSHOT saat tagihan dibuat.
// Baris tercipta saat admin usaha menekan "Saya sudah bayar" (langsung CLAIMED)
// atau admin platform mencatat pembayaran langsung (ACTIVE); memilih paket saja
// tidak menyimpan apa pun. Bukti & nominal tiap transfer ada di
// subscription_payments (satu tagihan bisa dibayar beberapa kali).
// Status: CLAIMED (ada pembayaran menunggu konfirmasi), UNDERPAID (diterima <
// harga, perlu dilengkapi), ACTIVE (lunas, periode terisi), REJECTED (ditolak,
// status akhir). "Habis" tidak disimpan: dihitung dari ends_at. Hanya ACTIVE yang
// memperpanjang tenants.subscription_until. Catatan keuangan: tidak pernah dihapus (jejak).
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: id(),
    tenantId: tenantColumn(),
    months: smallint("months").notNull(),
    price: rupiah("price").notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    // Terisi saat lunas: mulai dari akhir langganan yang sedang berjalan (bila
    // masih di masa depan) atau tanggal konfirmasi.
    startsAt: timestamptz("starts_at"),
    endsAt: timestamptz("ends_at"),
    paidAt: timestamptz("paid_at"),
    // Total yang sudah diterima admin (Σ subscription_payments ACCEPTED).
    amountPaid: rupiah("amount_paid").notNull().default(0),
    note: varchar("note", { length: 255 }),
    // Penolakan akhir: waktu + alasan, tampil ke admin usaha dan jadi jejak.
    rejectedAt: timestamptz("rejected_at"),
    rejectionNote: varchar("rejection_note", { length: 255 }),
    createdBy: userRef("created_by").notNull(),
    confirmedBy: userRef("confirmed_by"),
    createdAt: createdAt(),
    updatedAt: timestamptz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("idx_subscriptions_tenant_id").on(t.tenantId),
    index("idx_subscriptions_status").on(t.status),
    check("ck_subscriptions_status", sql`${t.status} IN ('CLAIMED', 'UNDERPAID', 'ACTIVE', 'REJECTED')`),
  ],
);

// Pembayaran per tagihan: satu baris per bukti transfer yang dikirim admin usaha
// (atau pencatatan langsung oleh admin platform). Admin platform mengisi nominal
// yang benar-benar masuk; bila kurang dari harga, tagihan menjadi UNDERPAID dan
// bukti berikutnya dikirim pada tagihan yang sama. Baris tidak pernah dihapus.
export const subscriptionPayments = pgTable(
  "subscription_payments",
  {
    id: id(),
    subscriptionId: varchar("subscription_id", { length: 36 })
      .notNull()
      .references(() => subscriptions.id, { onDelete: "restrict" }),
    tenantId: tenantColumn(),
    // PENDING (menunggu), ACCEPTED (nominal diakui), REJECTED (ditolak).
    status: varchar("status", { length: 20 }).notNull(),
    // Key bukti di lib/storage.ts, awalan folder bulan "YYYY-MM/". Null hanya
    // untuk pencatatan langsung oleh admin platform (tanpa bukti).
    proofKey: varchar("proof_key", { length: 255 }),
    // Catatan pengirim (bank pengirim, jam transfer).
    note: varchar("note", { length: 255 }),
    // Diisi admin platform saat memeriksa.
    amountReceived: rupiah("amount_received"),
    reviewNote: varchar("review_note", { length: 255 }),
    reviewedAt: timestamptz("reviewed_at"),
    reviewedBy: userRef("reviewed_by"),
    createdBy: userRef("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("idx_subscription_payments_subscription_id").on(t.subscriptionId),
    index("idx_subscription_payments_status").on(t.status),
    check("ck_subscription_payments_status", sql`${t.status} IN ('PENDING', 'ACCEPTED', 'REJECTED')`),
  ],
);
// [multi-tenant:end]

// Perangkat yang sedang login: SATU baris per login. `id` disimpan di cookie
// sesi; cookie hanya berlaku bila barisnya ada dan belum dicabut
// (lib/auth/dal.ts), sehingga satu perangkat bisa dikeluarkan tanpa menyentuh
// perangkat lain (session_version hanya untuk "semua perangkat", misal setelah
// ganti/reset password). Ditulis hanya saat login, logout, dan pencabutan,
// tidak di setiap request.
//
// device_id = ID acak browser (cookie tahan lama): login ulang dari browser
// yang sama bukan "perangkat baru". Baris kedaluwarsa dibersihkan berkala
// (hapus permanen).
export const sessions = pgTable(
  "sessions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: varchar("device_id", { length: 36 }).notNull(),
    // Hasil baca User-Agent, mis. "Chrome di Android".
    deviceLabel: varchar("device_label", { length: 120 }).notNull(),
    ipAddress: varchar("ip_address", { length: 45 }),
    // Perkiraan kota dari IP (header Vercel), mis. "Jakarta, Indonesia".
    location: varchar("location", { length: 100 }),
    createdAt: createdAt(),
    expiresAt: timestamptz("expires_at").notNull(),
    revokedAt: timestamptz("revoked_at"),
    // LOGOUT | REVOKED (dikeluarkan dari perangkat lain) | PASSWORD | REPLACED | LIMIT
    revokedReason: varchar("revoked_reason", { length: 20 }),
  },
  (t) => [
    index("idx_sessions_user_id_created_at").on(t.userId, t.createdAt),
    index("idx_sessions_expires_at").on(t.expiresAt),
  ],
);

// Catatan setiap percobaan login, dipakai untuk rate limiting. Dipisah dari
// audit_logs karena isinya banyak, bisa dari email yang tidak terdaftar, dan
// boleh dibersihkan berkala (misalnya data > 30 hari dihapus).
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: id(),
    email: varchar("email", { length: 100 }).notNull(),
    ipAddress: varchar("ip_address", { length: 45 }),
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  // Query rate limit selalu berbentuk "email/IP ini, sejak waktu X",
  // jadi index-nya gabungan (kolom pencarian, created_at).
  (t) => [
    index("idx_login_attempts_email_created_at").on(t.email, t.createdAt),
    index("idx_login_attempts_ip_address_created_at").on(t.ipAddress, t.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Log (append-only)
// ---------------------------------------------------------------------------

// Jejak audit: siapa melakukan apa, terhadap data apa, kapan, dari mana.
// Baris di tabel ini tidak boleh diubah atau dihapus oleh aplikasi.
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    // Pelaku. Null bila pelakunya belum login (misalnya percobaan login gagal).
    // RESTRICT: pengguna yang punya jejak tidak bisa dihapus (dan memang tidak dihapus).
    userId: varchar("user_id", { length: 36 }).references(() => users.id, { onDelete: "restrict" }),
    action: varchar("action", { length: 100 }).notNull(),
    entityName: varchar("entity_name", { length: 50 }).notNull(),
    entityId: varchar("entity_id", { length: 36 }).notNull(),
    // jsonb (bukan json): disimpan biner sehingga bisa di-query dan di-index.
    oldValues: jsonb("old_values"),
    newValues: jsonb("new_values"),
    ipAddress: varchar("ip_address", { length: 45 }), // 45 = panjang maksimal IPv6
    // [multi-tenant:start]
    // Usaha asal aktivitas; kosong = aktivitas tingkat platform.
    tenantId: varchar("tenant_id", { length: 36 }).references(() => tenants.id, { onDelete: "restrict" }),
    // [multi-tenant:end]
    createdAt: createdAt(),
  },
  (t) => [
    index("idx_audit_logs_tenant_id_created_at").on(t.tenantId, t.createdAt), // [multi-tenant]
    index("idx_audit_logs_entity_name_entity_id").on(t.entityName, t.entityId),
    index("idx_audit_logs_user_id").on(t.userId),
    index("idx_audit_logs_created_at").on(t.createdAt),
  ],
);

// Catatan error aplikasi (server dan browser): apa yang gagal, di mana, siapa
// terdampak, dan versi aplikasinya. Satu baris = satu kejadian; kejadian sama
// dikelompokkan lewat `fingerprint`. Isinya tidak boleh memuat data sensitif
// (lib/error-log.ts membersihkannya).
//
// user_id sengaja TANPA foreign key: catatan error tidak boleh gagal tersimpan
// karena data pengguna.
export const errorLogs = pgTable(
  "error_logs",
  {
    id: id(),
    createdAt: createdAt(),
    // Kode error Next.js (sama dengan yang tampil di halaman error).
    // Null untuk error yang tidak punya kode.
    digest: varchar("digest", { length: 100 }),
    // Hash nama + pesan (angka/UUID diseragamkan) + baris stack pertama.
    fingerprint: varchar("fingerprint", { length: 40 }).notNull(),
    // SERVER_ACTION | PAGE | ROUTE | CRON | CLIENT | EXTERNAL
    source: varchar("source", { length: 20 }).notNull(),
    errorName: varchar("error_name", { length: 100 }),
    message: varchar("message", { length: 1000 }).notNull(),
    stack: text("stack"),
    // Nama fungsi/route/cron yang gagal, misal "createUser".
    actionName: varchar("action_name", { length: 150 }),
    path: varchar("path", { length: 500 }), // tanpa query string
    method: varchar("method", { length: 10 }),
    appVersion: varchar("app_version", { length: 40 }), // hash commit deploy
    userId: varchar("user_id", { length: 36 }),
    role: varchar("role", { length: 20 }),
    userAgent: varchar("user_agent", { length: 200 }),
    // Info tambahan yang aman (id data, status HTTP, kode database).
    context: jsonb("context"),
    // NEW | RESOLVED | IGNORED, diatur admin per fingerprint.
    status: varchar("status", { length: 10 }).notNull().default("NEW"),
    resolvedAt: timestamptz("resolved_at"),
    // Admin yang menandai selesai/abaikan. Tanpa FK, sama alasannya dengan user_id.
    resolverUserId: varchar("resolver_user_id", { length: 36 }),
    note: varchar("note", { length: 500 }),
  },
  (t) => [
    check("ck_error_logs_status", sql`${t.status} IN ('NEW', 'RESOLVED', 'IGNORED')`),
    check("ck_error_logs_source", sql`${t.source} IN ('SERVER_ACTION', 'PAGE', 'ROUTE', 'CRON', 'CLIENT', 'EXTERNAL')`),
    index("idx_error_logs_created_at").on(t.createdAt),
    index("idx_error_logs_fingerprint_created_at").on(t.fingerprint, t.createdAt),
    index("idx_error_logs_digest").on(t.digest),
  ],
);

// ---------------------------------------------------------------------------
// Notifikasi
// ---------------------------------------------------------------------------

// Pemberitahuan di lonceng (features/notifications): kabar sekali lewat untuk
// satu pengguna. Hilang dari lonceng setelah dibuka (read_at diisi); baris
// lama dibersihkan berkala (hapus permanen).
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Jenis kabar, nilai KAPITAL bebas per fitur, mis. USER_CREATED.
    kind: varchar("kind", { length: 30 }).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    body: varchar("body", { length: 300 }),
    // Halaman tujuan di dalam aplikasi, misal "/users/<id>".
    href: varchar("href", { length: 200 }).notNull(),
    createdAt: createdAt(),
    readAt: timestamptz("read_at"),
  },
  (t) => [index("idx_notifications_user_id_read_at_created_at").on(t.userId, t.readAt, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Nomor dokumen
// ---------------------------------------------------------------------------

// Urutan nomor dokumen (lib/document-number.ts): satu baris per prefix per periode.
// Tabel teknis; baris lama boleh dibiarkan (kecil).
export const documentSequences = pgTable(
  "document_sequences",
  {
    id: id(),
    tenantId: tenantColumn(), // [multi-tenant]
    prefix: varchar("prefix", { length: 10 }).notNull(),
    // "2026-12" (reset bulanan) atau "2026" (reset tahunan).
    period: varchar("period", { length: 7 }).notNull(),
    lastValue: integer("last_value").notNull(),
  },
  (t) => [
    uniqueIndex("uq_document_sequences_tenant_id_prefix_period").on(t.tenantId, t.prefix, t.period), // [multi-tenant]
    // [single-tenant] uniqueIndex("uq_document_sequences_prefix_period").on(t.prefix, t.period),
  ],
);

// [example:start]
// ---------------------------------------------------------------------------
// Example (dibuat oleh pnpm gen:feature)
// ---------------------------------------------------------------------------

export const examples = pgTable(
  "examples",
  {
    id: id(),
    tenantId: tenantColumn(), // [multi-tenant]
    // EX-2026-12-0001, diisi lib/document-number.ts (reset bulanan).
    number: varchar("number", { length: 30 }).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    // Nilai: features/examples/constants.ts (EXAMPLE_CATEGORY_VALUES), dijaga CHECK di bawah.
    category: varchar("category", { length: 30 }).notNull(),
    // Nilai: features/examples/constants.ts (EXAMPLE_STATUS_VALUES), dijaga CHECK di bawah.
    status: varchar("status", { length: 30 }).notNull(),
    // Rupiah bulat (bigint), bukan float.
    amount: bigint("amount", { mode: "number" }).notNull(),
    quantity: integer("quantity"),
    dueDate: date("due_date", { mode: "string" }),
    contactPhone: varchar("contact_phone", { length: 20 }),
    isPriority: boolean("is_priority").notNull().default(false),
    notes: varchar("notes", { length: 500 }),
    // false = dinonaktifkan: tidak muncul di pilihan modul lain, riwayat tetap utuh.
    isActive: boolean("is_active").notNull().default(true),
    ...auditColumns(),
  },
  (t) => [
    // [multi-tenant:start]
    index("idx_examples_tenant_id").on(t.tenantId),
    uniqueIndex("uq_examples_tenant_id_number").on(t.tenantId, t.number),
    // [multi-tenant:end]
    // [single-tenant] uniqueIndex("uq_examples_number").on(t.number),
    check("ck_examples_category", sql`${t.category} IN ('GOODS', 'SERVICE')`),
    check("ck_examples_status", sql`${t.status} IN ('DRAFT', 'ACTIVE', 'DONE')`),
  ],
);

// ---------------------------------------------------------------------------
// Example Penjualan (transaksi dengan baris barang)
// ---------------------------------------------------------------------------

export const exampleSales = pgTable(
  "example_sales",
  {
    id: id(),
    tenantId: tenantColumn(), // [multi-tenant]
    // EXS-2026-12-0001, diisi saat difinalkan. Draf belum bernomor (NULL).
    number: varchar("number", { length: 30 }),
    saleDate: date("sale_date", { mode: "string" }).notNull(),
    customerName: varchar("customer_name", { length: 100 }).notNull(),
    // Nilai: features/example-sales/constants.ts (EXAMPLE_SALE_STATUS_VALUES), dijaga CHECK di bawah.
    status: varchar("status", { length: 30 }).notNull().default("DRAFT"),
    // Jumlah semua baris barang, dihitung server saat disimpan. Rupiah bulat (bigint).
    total: bigint("total", { mode: "number" }).notNull(),
    notes: varchar("notes", { length: 500 }),
    finalizedAt: timestamptz("finalized_at"),
    finalizedBy: userRef("finalized_by"),
    cancelledAt: timestamptz("cancelled_at"),
    cancelledBy: userRef("cancelled_by"),
    cancelReason: varchar("cancel_reason", { length: 500 }),
    ...auditColumns(),
  },
  (t) => [
    // [multi-tenant:start]
    index("idx_example_sales_tenant_id_sale_date").on(t.tenantId, t.saleDate),
    uniqueIndex("uq_example_sales_tenant_id_number").on(t.tenantId, t.number),
    // [multi-tenant:end]
    // [single-tenant] index("idx_example_sales_sale_date").on(t.saleDate),
    // [single-tenant] uniqueIndex("uq_example_sales_number").on(t.number),
    check("ck_example_sales_status", sql`${t.status} IN ('DRAFT', 'FINAL', 'CANCELLED')`),
    check("ck_example_sales_number", sql`(${t.status} = 'DRAFT') = (${t.number} IS NULL)`),
  ],
);

// Baris barang satu penjualan. Ditulis ulang setiap draf disimpan, jadi tanpa auditColumns()
// (riwayatnya di header dan audit log). Ikut terhapus bersama drafnya (CASCADE).
export const exampleSaleItems = pgTable(
  "example_sale_items",
  {
    id: id(),
    tenantId: tenantColumn(), // [multi-tenant]
    exampleSaleId: varchar("example_sale_id", { length: 36 })
      .notNull()
      .references(() => exampleSales.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    exampleId: varchar("example_id", { length: 36 })
      .notNull()
      .references(() => examples.id, { onDelete: "restrict" }),
    // Salinan nama saat disimpan: mengganti nama barang tidak mengubah transaksi lama.
    itemName: varchar("item_name", { length: 100 }).notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
  },
  (t) => [
    index("idx_example_sale_items_tenant_id").on(t.tenantId), // [multi-tenant]
    index("idx_example_sale_items_example_sale_id").on(t.exampleSaleId),
    index("idx_example_sale_items_example_id").on(t.exampleId),
    check("ck_example_sale_items_quantity", sql`${t.quantity} > 0`),
    check("ck_example_sale_items_unit_price", sql`${t.unitPrice} >= 0`),
  ],
);
// [example:end]
