import { randomBytes, randomUUID } from "node:crypto";
import { isUuid } from "@/lib/format";
import { appUrl } from "@/server/config";
import {
  isPgError, UNIQUE_VIOLATION, withoutTenant, withTenant, type Db,
} from "@/server/db";
import { sendEmail } from "@/server/email";
import { UserError } from "@/server/errors";
import { assertOwner, type Member, type Role } from "@/server/auth/member";
import { checkPassword, hashPassword } from "@/server/auth/password";
import { hashToken, newToken } from "@/server/auth/tokens";

const slugify = (name: string) =>
  name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-$/, "") || "salon";

/** New members start with Monday to Saturday, 9:00 to 18:00. */
const addDefaultHours = (db: Db, tenantId: string, membershipId: string) =>
  db.query(
    `insert into staff_hours (tenant_id, membership_id, weekday, opens, closes)
     select $1, $2, day, '09:00', '18:00' from generate_series(1, 6) day
     on conflict do nothing`,
    [tenantId, membershipId],
  );

export async function signUp(input: {
  name: string; email: string; password: string; salonName: string; timezone: string;
}) {
  const passwordHash = await hashPassword(input.password);
  const tenantId = randomUUID();
  const base = slugify(input.salonName);
  try {
    return await withTenant(tenantId, async (db) => {
      const user = await db.query<{ id: string }>(
        "insert into users (email, name, password_hash) values ($1, $2, $3) returning id",
        [input.email, input.name, passwordHash],
      );
      const userId = user.rows[0].id;
      let slug = base;
      for (;;) {
        const added = await db.query(
          `insert into tenants (id, name, slug, timezone) values ($1, $2, $3, $4)
           on conflict (slug) do nothing`,
          [tenantId, input.salonName, slug, input.timezone],
        );
        if (added.rowCount) break;
        slug = `${base}-${randomBytes(2).toString("hex")}`;
      }
      await db.query("insert into tenant_settings (tenant_id) values ($1)", [tenantId]);
      const member = await db.query<{ id: string }>(
        `insert into memberships (tenant_id, user_id, role) values ($1, $2, 'owner') returning id`,
        [tenantId, userId],
      );
      await addDefaultHours(db, tenantId, member.rows[0].id);
      return { userId, tenantId, slug };
    });
  } catch (error) {
    if (isPgError(error, UNIQUE_VIOLATION)) {
      throw new UserError("An account with this email already exists. Log in instead.");
    }
    throw error;
  }
}

export async function logIn(email: string, password: string) {
  const user = await withoutTenant(async (db) =>
    (await db.query<{ id: string; password_hash: string }>(
      "select id, password_hash from users where email = $1", [email],
    )).rows[0],
  );
  if (!(await checkPassword(password, user?.password_hash))) {
    throw new UserError("That email and password don't match.");
  }
  return user.id;
}

export async function requestPasswordReset(email: string) {
  const token = newToken();
  const found = await withoutTenant(async (db) => {
    const { rowCount } = await db.query(
      `insert into password_resets (token_hash, user_id, expires_at)
       select $1, id, now() + interval '1 hour' from users where email = $2`,
      [hashToken(token), email],
    );
    return rowCount;
  });
  if (found) {
    await sendEmail({
      to: email,
      subject: "Reset your password",
      text: `Choose a new password here:\n${appUrl()}/reset/${token}\n\nThe link works for one hour. If you didn't ask for it, ignore this email.`,
    });
  }
}

export async function resetPassword(token: string, password: string) {
  const passwordHash = await hashPassword(password);
  await withoutTenant(async (db) => {
    const { rows } = await db.query<{ user_id: string }>(
      "delete from password_resets where token_hash = $1 and expires_at > now() returning user_id",
      [hashToken(token)],
    );
    if (!rows[0]) throw new UserError("This link has expired. Ask for a new one.");
    const { user_id } = rows[0];
    await db.query("update users set password_hash = $1 where id = $2", [passwordHash, user_id]);
    // Sign out everywhere and cancel any other reset links.
    await db.query("delete from sessions where user_id = $1", [user_id]);
    await db.query("delete from password_resets where user_id = $1", [user_id]);
  });
}

// ---------- Invites ----------

export async function inviteMember(member: Member, email: string, role: Role) {
  assertOwner(member);
  const secret = newToken();
  await withTenant(member.tenant.id, async (db) => {
    const existing = await db.query(
      `select 1 from memberships m join users u on u.id = m.user_id
       where u.email = $1 and m.active and m.tenant_id = $2`,
      [email, member.tenant.id],
    );
    if (existing.rowCount) throw new UserError("This person is already on your team.");
    await db.query("delete from invites where email = $1 and accepted_at is null", [email]);
    await db.query(
      `insert into invites (tenant_id, email, role, token_hash, expires_at)
       values ($1, $2, $3, $4, now() + interval '7 days')`,
      [member.tenant.id, email, role, hashToken(secret)],
    );
  });
  // The salon's ID is in the link, so the invite can be read inside that salon.
  const url = `${appUrl()}/invite/${member.tenant.id}.${secret}`;
  await sendEmail({
    to: email,
    subject: `Join ${member.tenant.name}`,
    text: `${member.userName} invited you to join ${member.tenant.name}.\n\nAccept here:\n${url}\n\nThe link works for 7 days.`,
  });
  return url;
}

type Invite = { id: string; email: string; role: Role; salon: string; hasAccount: boolean };

const splitInvite = (token: string) => {
  const [tenantId, secret] = token.split(".");
  return isUuid(tenantId) && secret ? { tenantId, secret } : null;
};

const readInvite = async (db: Db, secret: string): Promise<Invite | undefined> =>
  (await db.query<Invite>(
    `select i.id, i.email, i.role, t.name as salon,
            exists (select 1 from users u where u.email = i.email) as "hasAccount"
     from invites i join tenants t on t.id = i.tenant_id
     where i.token_hash = $1 and i.accepted_at is null and i.expires_at > now()
     for update of i`,
    [hashToken(secret)],
  )).rows[0];

export async function findInvite(token: string) {
  const parts = splitInvite(token);
  return parts ? withTenant(parts.tenantId, (db) => readInvite(db, parts.secret)) : undefined;
}

/** New people set a password. People with an account prove it with their current one. */
export async function acceptInvite(token: string, name: string, password: string) {
  const parts = splitInvite(token);
  const invite = await findInvite(token);
  if (!parts || !invite) throw new UserError("This invite has expired. Ask the owner for a new one.");

  const existingId = invite.hasAccount ? await logIn(invite.email, password) : null;
  if (!existingId && !name) throw new UserError("Enter your name.");
  const passwordHash = existingId ? null : await hashPassword(password);

  return withTenant(parts.tenantId, async (db) => {
    if (!(await readInvite(db, parts.secret))) {
      throw new UserError("This invite has already been used.");
    }
    const userId = existingId ?? (await db.query<{ id: string }>(
      "insert into users (email, name, password_hash) values ($1, $2, $3) returning id",
      [invite.email, name, passwordHash],
    )).rows[0].id;
    const joined = await db.query<{ id: string }>(
      `insert into memberships (tenant_id, user_id, role) values ($1, $2, $3)
       on conflict (tenant_id, user_id) do update set active = true, role = excluded.role
       returning id`,
      [parts.tenantId, userId, invite.role],
    );
    await addDefaultHours(db, parts.tenantId, joined.rows[0].id);
    await db.query("update invites set accepted_at = now() where id = $1", [invite.id]);
    return { userId, tenantId: parts.tenantId };
  });
}
