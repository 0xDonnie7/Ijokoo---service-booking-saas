import { execFileSync } from "node:child_process";
import pg from "pg";

/** Builds a fresh "booking_test" database, so tests never touch your own data. */
export default async function setup() {
  const host = process.env.TEST_DB_HOST ?? "localhost:5432";
  const admin = new pg.Client(`postgres://postgres:localdev@${host}/postgres`);
  await admin.connect();
  await admin.query("drop database if exists booking_test with (force)");
  await admin.query("create database booking_test");
  await admin.end();
  execFileSync(process.execPath, ["scripts/migrate.mjs"], {
    env: {
      ...process.env,
      DATABASE_URL: `postgres://app_user:localapp@${host}/booking_test`,
      DATABASE_ADMIN_URL: `postgres://postgres:localdev@${host}/booking_test`,
    },
  });
}
