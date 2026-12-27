import { headers } from "next/headers";
import { withoutTenant } from "@/server/db";
import { UserError } from "@/server/errors";

/** Counts attempts in the database, so the limit holds across several containers. */
export async function limit(key: string, max: number, minutes: number) {
  const count = await withoutTenant(async (db) => {
    const { rows } = await db.query<{ count: number }>(
      `insert into rate_limits as r (key, count, window_ends)
       values ($1, 1, now() + make_interval(mins => $2))
       on conflict (key) do update set
         count = case when r.window_ends < now() then 1 else r.count + 1 end,
         window_ends = case when r.window_ends < now()
           then now() + make_interval(mins => $2) else r.window_ends end
       returning count`,
      [key, minutes],
    );
    return rows[0].count;
  });
  if (count > max) throw new UserError("Too many attempts. Wait a few minutes and try again.");
}

export async function clientIp() {
  // The AWS load balancer adds the real address last. Earlier entries can be forged.
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}
