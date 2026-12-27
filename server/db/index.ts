import { Pool, type PoolClient } from "pg";

export type Db = Pick<PoolClient, "query">;

// Next.js reloads files during development, so keep one pool on globalThis.
const store = globalThis as unknown as { pool?: Pool };

function pool() {
  if (!store.pool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    store.pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
    store.pool.on("error", (error) => console.error("Idle database connection failed", error));
  }
  return store.pool;
}

async function transaction<T>(
  setting: "app.tenant_id" | "app.user_id" | null,
  value: string,
  work: (db: Db) => Promise<T>,
): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    // The third argument (true) limits the setting to this transaction, so it
    // can't leak to the next request that reuses this connection.
    if (setting) await client.query("select set_config($1, $2, true)", [setting, value]);
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Use for every query about a salon's data. PostgreSQL hides all other salons. */
export const withTenant = <T>(tenantId: string, work: (db: Db) => Promise<T>) =>
  transaction("app.tenant_id", tenantId, work);

/** Use to look up which salons a person belongs to. */
export const withUser = <T>(userId: string, work: (db: Db) => Promise<T>) =>
  transaction("app.user_id", userId, work);

/** Use for tables that no salon owns: users, sessions, password resets, rate limits. */
export const withoutTenant = <T>(work: (db: Db) => Promise<T>) => transaction(null, "", work);

export const isPgError = (error: unknown, code: string) =>
  typeof error === "object" && error !== null && (error as { code?: string }).code === code;

export const UNIQUE_VIOLATION = "23505";
export const EXCLUSION_VIOLATION = "23P01";
