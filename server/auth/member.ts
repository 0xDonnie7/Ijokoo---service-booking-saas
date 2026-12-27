import { withUser } from "@/server/db";
import { UserError } from "@/server/errors";

export type Role = "owner" | "staff";
export type Tenant = { id: string; name: string; slug: string; timezone: string };
export type Member = { id: string; userId: string; userName: string; role: Role; tenant: Tenant };

/** Every salon where this person is active, oldest first. */
export const listMemberships = (userId: string) =>
  withUser(userId, async (db): Promise<Member[]> => {
    const { rows } = await db.query(
      `select m.id, m.role, u.name as user_name, t.id as tenant_id, t.name, t.slug, t.timezone
       from memberships m join tenants t on t.id = m.tenant_id join users u on u.id = m.user_id
       where m.user_id = $1 and m.active order by m.created_at`,
      [userId],
    );
    return rows.map((r) => ({
      id: r.id,
      userId,
      userName: r.user_name,
      role: r.role,
      tenant: { id: r.tenant_id, name: r.name, slug: r.slug, timezone: r.timezone },
    }));
  });

/** Services call this themselves, so hiding a button is never the only protection. */
export function assertOwner(member: Member) {
  if (member.role !== "owner") throw new UserError("Only the salon owner can do this.");
}
