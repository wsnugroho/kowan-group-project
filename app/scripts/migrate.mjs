// Menjalankan migrasi Drizzle (folder drizzle/). Dipakai lokal (`npm run db:migrate`)
// dan di produksi sebagai predeploy Dokku.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { fileURLToPath } from "node:url";

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile(".env.local");
  } catch {}
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL belum diset");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  console.log("migrasi selesai");
} finally {
  await pool.end();
}
