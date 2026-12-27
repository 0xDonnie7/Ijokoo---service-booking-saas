// Creates app_user if needed, then runs each new file in db/migrations once.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

try {
  process.loadEnvFile();
} catch {
  // No .env file, as in production. Settings come from the environment.
}

const { DATABASE_ADMIN_URL, DATABASE_URL } = process.env;
if (!DATABASE_ADMIN_URL || !DATABASE_URL) {
  console.error("Set DATABASE_ADMIN_URL and DATABASE_URL first (see .env.example).");
  process.exit(1);
}

const appUrl = new URL(DATABASE_URL);
if (appUrl.username !== "app_user") {
  console.error("DATABASE_URL must connect as app_user, or tenant separation is skipped.");
  process.exit(1);
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../db/migrations");
const db = new pg.Client({ connectionString: DATABASE_ADMIN_URL });
await db.connect();

try {
  await db.query("select pg_advisory_lock(727274)"); // one migration run at a time

  const exists = await db.query("select 1 from pg_roles where rolname = 'app_user'");
  const verb = exists.rowCount ? "alter" : "create";
  const password = db.escapeLiteral(decodeURIComponent(appUrl.password));
  await db.query(`${verb} role app_user login password ${password}`);

  await db.query(`create table if not exists schema_migrations (
    name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set(
    (await db.query("select name from schema_migrations")).rows.map((r) => r.name),
  );

  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    await db.query("begin");
    try {
      await db.query(await readFile(path.join(dir, name), "utf8"));
      await db.query("insert into schema_migrations (name) values ($1)", [name]);
      await db.query("commit");
    } catch (error) {
      await db.query("rollback");
      throw error;
    }
    console.log(`Applied ${name}`);
  }
  console.log("Database is up to date.");
} finally {
  await db.end();
}
