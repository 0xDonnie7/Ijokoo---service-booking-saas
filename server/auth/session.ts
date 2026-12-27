import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { withoutTenant } from "@/server/db";
import { listMemberships } from "./member";
import { hashToken, newToken } from "./tokens";

const SESSION = "session";
const SALON = "salon";
const DAYS = 14;

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: (process.env.APP_URL ?? "").startsWith("https://"),
  path: "/",
  maxAge: DAYS * 24 * 60 * 60,
});

export async function startSession(userId: string) {
  const token = newToken();
  await withoutTenant((db) =>
    db.query(
      `insert into sessions (token_hash, user_id, expires_at)
       values ($1, $2, now() + make_interval(days => $3))`,
      [hashToken(token), userId, DAYS],
    ),
  );
  (await cookies()).set(SESSION, token, cookieOptions());
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION)?.value;
  if (token) {
    await withoutTenant((db) =>
      db.query("delete from sessions where token_hash = $1", [hashToken(token)]),
    );
  }
  jar.delete(SESSION);
  jar.delete(SALON);
}

/** cache() means one database lookup per page, however many components ask. */
export const getMemberships = cache(async () => {
  const token = (await cookies()).get(SESSION)?.value;
  if (!token) return null;
  const userId = await withoutTenant(async (db) => {
    const { rows } = await db.query<{ user_id: string }>(
      "select user_id from sessions where token_hash = $1 and expires_at > now()",
      [hashToken(token)],
    );
    return rows[0]?.user_id;
  });
  return userId ? listMemberships(userId) : null;
});

export async function requireMember() {
  const memberships = await getMemberships();
  if (!memberships) redirect("/login");
  if (memberships.length === 0) redirect("/no-salon");
  const chosen = (await cookies()).get(SALON)?.value;
  return memberships.find((m) => m.tenant.id === chosen) ?? memberships[0];
}

/** For owner-only pages. */
export async function requireOwner() {
  const member = await requireMember();
  if (member.role !== "owner") redirect("/dashboard");
  return member;
}

export async function chooseSalon(tenantId: string) {
  (await cookies()).set(SALON, tenantId, cookieOptions());
}
