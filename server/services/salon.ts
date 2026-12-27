import { withoutTenant, withTenant, type Db } from "@/server/db";
import { UserError } from "@/server/errors";
import { assertOwner, type Member, type Role, type Tenant } from "@/server/auth/member";

export type Service = {
  id: string; name: string; duration_min: number; price_kobo: number; active: boolean;
};
export type Hours = { weekday: number; opens: string; closes: string };
export type StaffMember = {
  id: string; name: string; email: string; role: Role; hours: Hours[];
};

export const findTenant = (slug: string) =>
  withoutTenant(async (db): Promise<Tenant | undefined> =>
    (await db.query("select id, name, slug, timezone from tenants where slug = $1", [slug])).rows[0],
  );

// ---------- Services ----------

export const listServices = (tenantId: string, onlyActive = false) =>
  withTenant(tenantId, async (db): Promise<Service[]> =>
    (await db.query(
      `select id, name, duration_min, price_kobo, active from services
       where active or not $1 order by active desc, name`,
      [onlyActive],
    )).rows,
  );

type ServiceInput = { name: string; durationMin: number; priceKobo: number };

export async function addService(member: Member, input: ServiceInput) {
  assertOwner(member);
  await withTenant(member.tenant.id, (db) =>
    db.query(
      "insert into services (tenant_id, name, duration_min, price_kobo) values ($1, $2, $3, $4)",
      [member.tenant.id, input.name, input.durationMin, input.priceKobo],
    ),
  );
}

/** Existing bookings keep the price and length they were made with. */
export async function updateService(
  member: Member, id: string, input: ServiceInput & { active: boolean },
) {
  assertOwner(member);
  const { rowCount } = await withTenant(member.tenant.id, (db) =>
    db.query(
      `update services set name = $2, duration_min = $3, price_kobo = $4, active = $5
       where id = $1`,
      [id, input.name, input.durationMin, input.priceKobo, input.active],
    ),
  );
  if (!rowCount) throw new UserError("That service no longer exists.");
}

// ---------- Team ----------

export const listStaff = (tenantId: string) =>
  withTenant(tenantId, async (db): Promise<StaffMember[]> =>
    (await db.query(
      `select m.id, u.name, u.email, m.role,
         coalesce((select json_agg(json_build_object(
             'weekday', h.weekday,
             'opens', to_char(h.opens, 'HH24:MI'),
             'closes', to_char(h.closes, 'HH24:MI')) order by h.weekday)
           from staff_hours h where h.membership_id = m.id), '[]') as hours
       from memberships m join users u on u.id = m.user_id
       where m.active order by m.created_at`,
    )).rows,
  );

export const listInvites = (member: Member) => {
  assertOwner(member);
  return withTenant(member.tenant.id, async (db) =>
    (await db.query<{ id: string; email: string; role: Role }>(
      `select id, email, role from invites
       where accepted_at is null and expires_at > now() order by created_at`,
    )).rows,
  );
};

export async function setHours(member: Member, membershipId: string, hours: Hours[]) {
  assertOwner(member);
  if (hours.some((h) => h.closes <= h.opens)) {
    throw new UserError("Closing time must be after opening time.");
  }
  await withTenant(member.tenant.id, async (db) => {
    await db.query("delete from staff_hours where membership_id = $1", [membershipId]);
    for (const h of hours) {
      await db.query(
        `insert into staff_hours (tenant_id, membership_id, weekday, opens, closes)
         values ($1, $2, $3, $4, $5)`,
        [member.tenant.id, membershipId, h.weekday, h.opens, h.closes],
      );
    }
  });
}

export async function removeStaff(member: Member, membershipId: string) {
  assertOwner(member);
  if (membershipId === member.id) throw new UserError("You can't remove yourself.");
  await withTenant(member.tenant.id, async (db: Db) => {
    const upcoming = await db.query(
      `select 1 from bookings
       where staff_id = $1 and status in ('pending', 'confirmed') and ends_at > now() limit 1`,
      [membershipId],
    );
    if (upcoming.rowCount) {
      throw new UserError("This person still has upcoming bookings. Cancel or finish those first.");
    }
    await db.query("update memberships set active = false where id = $1", [membershipId]);
  });
}

// ---------- Settings ----------

export const getSubaccount = (tenantId: string) =>
  withTenant(tenantId, async (db) =>
    (await db.query<{ paystack_subaccount: string | null }>(
      "select paystack_subaccount from tenant_settings",
    )).rows[0]?.paystack_subaccount ?? null,
  );

export async function updateSettings(
  member: Member, input: { name: string; timezone: string; subaccount: string | null },
) {
  assertOwner(member);
  await withTenant(member.tenant.id, async (db) => {
    await db.query("update tenants set name = $2, timezone = $3 where id = $1", [
      member.tenant.id, input.name, input.timezone,
    ]);
    await db.query("update tenant_settings set paystack_subaccount = $1", [input.subaccount]);
  });
}
