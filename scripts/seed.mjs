#!/usr/bin/env node
/**
 * Seed the Supabase reference catalogue (shops, brands, products, codes).
 *
 * Usage:
 *   SUPABASE_DB_URL="postgresql://postgres:...@db.xxx.supabase.co:5432/postgres" npm run seed
 *
 * The connection string is on the Supabase dashboard under
 * Project settings → Database → Connection string → URI. Use the direct
 * connection (or the pooler with ?pgbouncer=true) and keep it out of git.
 *
 * The demo app does not need this: it ships with an in-memory seed. This script
 * is for the production Supabase path.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function loadEnvFile(name) {
  try {
    const raw = await readFile(path.join(root, name), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key]) continue;
      process.env[key] = rawValue.replace(/^['"]|['"]$/g, "");
    }
  } catch {
    // No .env file is fine; the URL can come from the shell.
  }
}

await loadEnvFile(".env.local");
await loadEnvFile(".env");

const connectionString =
  process.env.SUPABASE_DB_URL ??
  process.env.DATABASE_URL ??
  process.env.POSTGRES_URL;

if (!connectionString) {
  console.error(
    [
      "No database connection string found.",
      "",
      "Set SUPABASE_DB_URL (Project settings → Database → Connection string → URI)",
      "in .env.local or in the shell, then run `npm run seed` again.",
      "",
      "Alternatively run `supabase db reset` with the Supabase CLI, which applies",
      "the migrations and supabase/seed.sql automatically.",
    ].join("\n"),
  );
  process.exit(1);
}

let Client;
try {
  ({ default: Client } = await import("pg"));
} catch {
  console.error("The `pg` package is missing. Run `npm install` and try again.");
  process.exit(1);
}

const sql = await readFile(path.join(root, "supabase", "seed.sql"), "utf8");
const needsSsl =
  /supabase\.(co|com)/.test(connectionString) ||
  /sslmode=(require|verify)/.test(connectionString);

const client = new Client({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
});

try {
  await client.connect();
  await client.query(sql);
  const { rows } = await client.query(
    "select (select count(*) from public.products) as products, (select count(*) from public.codes) as codes",
  );
  console.log(
    `Reference data seeded: ${rows[0].products} products, ${rows[0].codes} codes.`,
  );
  console.log("Next: sign in to the app and post the first community review.");
} catch (error) {
  console.error("Seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
