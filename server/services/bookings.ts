import { randomBytes } from "node:crypto";
import { formatDateTime, formatMoney, localDate } from "@/lib/format";
import { appUrl } from "@/server/config";
import { EXCLUSION_VIOLATION, isPgError, withTenant, type Db } from "@/server/db";
import { sendEmail } from "@/server/email";
import { UserError } from "@/server/errors";
import type { Member, Tenant } from "@/server/auth/member";

export const HOLD_MINUTES = 15;
const PUBLIC_NOTICE_MINUTES = 30;
const SLOT_TAKEN = "That time has just been taken. Choose another one.";

export type BookingStatus =
  | "pending" | "confirmed" | "completed" | "cancelled" | "expired" | "no_show";

export type Booking = {
  id: string; starts_at: Date; ends_at: Date; status: BookingStatus; price_kobo: number;
  public_code: string; staff_id: string; staff: string; service: string;
  customer: string; customer_email: string; customer_phone: string;
};

const SELECT_BOOKING = `
  select b.id, b.starts_at, b.ends_at, b.status, b.price_kobo, b.public_code, b.staff_id,
         u.name as staff, s.name as service,
         c.name as customer, c.email as customer_email, c.phone as customer_phone
  from bookings b
  join services s on s.id = b.service_id
  join customers c on c.id = b.customer_id
  join memberships m on m.id = b.staff_id
  join users u on u.id = m.user_id`;

/** Frees slots whose customers never paid. */
export const releaseExpiredHolds = (db: Db) =>
  db.query(
    `update bookings set status = 'expired', hold_expires_at = null
     where status = 'pending' and hold_expires_at < now()`,
  );

// ---------- Free times ----------

type SlotQuery = {
  staffId: string; durationMin: number; date: string; timezone: string; noticeMin: number;
};

/**
 * Start times every 15 minutes inside the staff member's hours, without the taken ones.
 * PostgreSQL turns the salon's local hours into exact times, so clock changes are right.
 */
const querySlots = async (db: Db, q: SlotQuery): Promise<Date[]> =>
  (await db.query<{ slot: Date }>(
    `select slot
     from staff_hours h
     join memberships m on m.id = h.membership_id and m.active
     cross join lateral generate_series(
       ($2::date + h.opens) at time zone $3,
       (($2::date + h.closes) at time zone $3) - make_interval(mins => $4),
       interval '15 minutes') slot
     where h.membership_id = $1
       and h.weekday = extract(dow from $2::date)
       and slot >= now() + make_interval(mins => $5)
       and not exists (
         select 1 from bookings b
         where b.staff_id = $1
           and (b.status = 'confirmed' or (b.status = 'pending' and b.hold_expires_at > now()))
           and tstzrange(b.starts_at, b.ends_at) && tstzrange(slot, slot + make_interval(mins => $4)))
     order by slot`,
    [q.staffId, q.date, q.timezone, q.durationMin, q.noticeMin],
  )).rows.map((r) => r.slot);

export const listSlots = (
  tenant: Tenant,
  q: { staffId: string; durationMin: number; date: string; isPublic: boolean },
) =>
  withTenant(tenant.id, (db) =>
    querySlots(db, {
      ...q, timezone: tenant.timezone, noticeMin: q.isPublic ? PUBLIC_NOTICE_MINUTES : 0,
    }),
  );

// ---------- Making a booking ----------

export type NewBooking = {
  serviceId: string; staffId: string; startsAt: Date;
  customer: { name: string; email: string; phone: string };
};

export type CreatedBooking = {
  id: string; code: string; payment: { reference: string; amountKobo: number } | null;
};

/**
 * Public bookings with a price are held as "pending" until the customer pays.
 * Free bookings, and bookings made by the salon's own team, are confirmed at once.
 */
export async function createBooking(
  tenant: Tenant, input: NewBooking, isPublic: boolean,
): Promise<CreatedBooking> {
  let created: CreatedBooking;
  try {
    created = await withTenant(tenant.id, async (db) => {
      await releaseExpiredHolds(db);

      const service = (await db.query<{ duration_min: number; price_kobo: number }>(
        "select duration_min, price_kobo from services where id = $1 and active", [input.serviceId],
      )).rows[0];
      if (!service) throw new UserError("That service is no longer available.");

      const slots = await querySlots(db, {
        staffId: input.staffId,
        durationMin: service.duration_min,
        date: localDate(input.startsAt, tenant.timezone),
        timezone: tenant.timezone,
        noticeMin: isPublic ? PUBLIC_NOTICE_MINUTES : 0,
      });
      if (!slots.some((slot) => slot.getTime() === input.startsAt.getTime())) {
        throw new UserError(SLOT_TAKEN);
      }

      const { name, email, phone } = input.customer;
      const customerId =
        (await db.query<{ id: string }>(
          "select id from customers where email = $1 and name = $2 and phone = $3 limit 1",
          [email, name, phone],
        )).rows[0]?.id ??
        (await db.query<{ id: string }>(
          `insert into customers (tenant_id, name, email, phone) values ($1, $2, $3, $4)
           returning id`,
          [tenant.id, name, email, phone],
        )).rows[0].id;

      const mustPay = isPublic && service.price_kobo > 0;
      const code = randomBytes(16).toString("hex");
      const booking = await db.query<{ id: string }>(
        `insert into bookings (tenant_id, service_id, staff_id, customer_id, starts_at, ends_at,
                               status, price_kobo, public_code, hold_expires_at)
         values ($1, $2, $3, $4, $5::timestamptz, $5::timestamptz + make_interval(mins => $6),
                 $7, $8, $9, case when $7 = 'pending' then now() + make_interval(mins => $10) end)
         returning id`,
        [tenant.id, input.serviceId, input.staffId, customerId, input.startsAt,
          service.duration_min, mustPay ? "pending" : "confirmed", service.price_kobo, code,
          HOLD_MINUTES],
      );
      const id = booking.rows[0].id;
      if (!mustPay) return { id, code, payment: null };

      // The salon's ID is part of the reference, so a webhook knows where to look.
      const reference = `${tenant.id}.${randomBytes(12).toString("hex")}`;
      await db.query(
        `insert into payments (tenant_id, booking_id, reference, amount_kobo)
         values ($1, $2, $3, $4)`,
        [tenant.id, id, reference, service.price_kobo],
      );
      return { id, code, payment: { reference, amountKobo: service.price_kobo } };
    });
  } catch (error) {
    // Two people pressed "Book" together. The database let only one through.
    if (isPgError(error, EXCLUSION_VIOLATION)) throw new UserError(SLOT_TAKEN);
    throw error;
  }
  if (!created.payment) await emailConfirmation(tenant, created.id);
  return created;
}

/** Used when the payment page couldn't be opened, so the slot is free again at once. */
export const releaseHold = (tenant: Tenant, bookingId: string) =>
  withTenant(tenant.id, (db) =>
    db.query(
      `update bookings set status = 'expired', hold_expires_at = null
       where id = $1 and status = 'pending'`,
      [bookingId],
    ),
  );

export async function emailConfirmation(tenant: Tenant, bookingId: string) {
  const booking = await withTenant(tenant.id, async (db) =>
    (await db.query<Booking>(`${SELECT_BOOKING} where b.id = $1`, [bookingId])).rows[0],
  );
  if (!booking) return;
  await sendEmail({
    to: booking.customer_email,
    subject: `Booking confirmed: ${booking.service} at ${tenant.name}`,
    text: [
      `Hello ${booking.customer},`, "",
      `Your booking at ${tenant.name} is confirmed.`, "",
      `Service: ${booking.service}`,
      `With: ${booking.staff}`,
      `When: ${formatDateTime(booking.starts_at, tenant.timezone)}`,
      `Price: ${formatMoney(booking.price_kobo)}`, "",
      `See your booking: ${appUrl()}/book/${tenant.slug}/done?code=${booking.public_code}`,
    ].join("\n"),
  });
}

// ---------- Reading bookings ----------

export const findByCode = (tenant: Tenant, code: string) =>
  withTenant(tenant.id, async (db) =>
    (await db.query<Booking & { reference: string | null; payment_status: string | null }>(
      `select x.*, p.reference, p.status as payment_status
       from (${SELECT_BOOKING} where b.public_code = $1) x
       left join payments p on p.booking_id = x.id`,
      [code],
    )).rows[0],
  );

/** Owners see everyone's bookings. Staff see only their own. */
export const listDay = (member: Member, date: string) =>
  withTenant(member.tenant.id, async (db) =>
    (await db.query<Booking>(
      `${SELECT_BOOKING}
       where b.starts_at >= $1::date::timestamp at time zone $2
         and b.starts_at < ($1::date + 1)::timestamp at time zone $2
         and (b.status in ('confirmed', 'completed', 'no_show')
              or (b.status = 'pending' and b.hold_expires_at > now()))
         and ($3 or b.staff_id = $4)
       order by b.starts_at`,
      [date, member.tenant.timezone, member.role === "owner", member.id],
    )).rows,
  );

export const getBooking = (member: Member, id: string) =>
  withTenant(member.tenant.id, async (db) =>
    (await db.query<Booking & { payment_status: string | null }>(
      `select x.*, p.status as payment_status
       from (${SELECT_BOOKING} where b.id = $1 and ($2 or b.staff_id = $3)) x
       left join payments p on p.booking_id = x.id`,
      [id, member.role === "owner", member.id],
    )).rows[0],
  );

// ---------- Changing a booking ----------

export async function setBookingStatus(
  member: Member, id: string, status: "completed" | "cancelled" | "no_show",
) {
  const booking = await withTenant(member.tenant.id, async (db) => {
    const { rowCount } = await db.query(
      `update bookings set status = $2, hold_expires_at = null
       where id = $1 and ($3 or staff_id = $4)
         and (status = 'confirmed' or (status = 'pending' and $2 = 'cancelled'))
         and ($2 = 'cancelled' or starts_at <= now())`,
      [id, status, member.role === "owner", member.id],
    );
    if (!rowCount) throw new UserError("This booking can't be changed that way.");
    if (status === "cancelled") {
      await db.query(
        `update payments set status = 'needs_refund', note = 'The salon cancelled the booking'
         where booking_id = $1 and status = 'paid'`,
        [id],
      );
    }
    return (await db.query<Booking>(`${SELECT_BOOKING} where b.id = $1`, [id])).rows[0];
  });
  if (status === "cancelled") {
    await sendEmail({
      to: booking.customer_email,
      subject: `Booking cancelled: ${booking.service} at ${member.tenant.name}`,
      text: `Hello ${booking.customer},\n\n${member.tenant.name} has cancelled your ${booking.service} booking for ${formatDateTime(booking.starts_at, member.tenant.timezone)}.\n\nIf you have paid, contact the salon about your refund.`,
    });
  }
}
