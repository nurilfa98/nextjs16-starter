// Koneksi database. Hanya file di dalam DAL (lib/auth/dal.ts, features/*/queries.ts,
// features/*/actions.ts) yang boleh meng-import `db`.
//
// Referensi:
// - https://orm.drizzle.team/docs/get-started-postgresql (driver postgres.js)
// - node_modules/next/dist/docs/01-app/02-guides/data-security.md

import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

// Saat `pnpm dev`, Next.js memuat ulang modul setiap ada file yang berubah.
// Kalau koneksi dibuat langsung di sini, setiap reload membuka koneksi baru
// sampai PostgreSQL menolak ("too many connections"). Menyimpan client di
// globalThis membuat koneksi lama dipakai ulang. Di production modul hanya
// dimuat sekali, jadi trik ini tidak diperlukan.
const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };

// postgres() belum langsung terhubung; koneksi baru dibuka saat query pertama.
const client = globalForDb.pgClient ?? postgres(env.DATABASE_URL);

if (env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle({ client, schema });

// Error asli PostgreSQL. Drizzle membungkus error postgres.js di `cause`.
// Daftar kode: https://www.postgresql.org/docs/current/errcodes-appendix.html
type PgError = { code?: unknown; constraint_name?: unknown; table_name?: unknown };

function pgError(error: unknown): PgError | null {
  const isPg = (e: unknown): e is PgError => typeof (e as PgError | null)?.code === "string";
  if (isPg(error)) return error;
  const cause = (error as { cause?: unknown } | null)?.cause;
  return isPg(cause) ? cause : null;
}

// "Unique violation" (kode 23505), misalnya email sudah dipakai user lain.
export function isUniqueViolation(error: unknown) {
  return pgError(error)?.code === "23505";
}

// Nama constraint yang dilanggar, untuk membedakan misalnya "nama sudah ada" dan
// "email sudah dipakai" dalam satu transaksi. Null bila bukan unique violation.
export function violatedConstraint(error: unknown): string | null {
  const value = isUniqueViolation(error) ? pgError(error)?.constraint_name : null;
  return typeof value === "string" ? value : null;
}

// Hapus ditolak karena data masih dirujuk tabel lain (foreign key RESTRICT, kode
// 23503). Hasilnya nama tabel yang merujuk (mis. "sales"), atau null bila bukan
// error ini. Pesan untuk pengguna: inUseResult() di lib/action-helpers.ts.
export function referencingTable(error: unknown): string | null {
  const pg = pgError(error);
  if (pg?.code !== "23503") return null;
  return typeof pg.table_name === "string" ? pg.table_name : "";
}
