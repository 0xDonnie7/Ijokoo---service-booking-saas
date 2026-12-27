import { isUuid } from "@/lib/format";
import { appUrl, usesFakePayments } from "@/server/config";
import { EXCLUSION_VIOLATION, isPgError, withTenant } from "@/server/db";
import { sendEmail } from "@/server/email";
import { UserError } from "@/server/errors";
import { assertOwner, type Member, type Tenant } from "@/server/auth/member";
import { getTransaction, startTransaction } from "@/server/paystack/client";
import { emailConfirmation, releaseHold, type CreatedBooking } from "./bookings";
import { getSubaccount } from "./salon";

/** Returns the address where the customer pays. */
export async function openCheckout(tenant: Tenant, booking: CreatedBooking, email: string) {
  if (!booking.payment) throw new Error("This booking has nothing to pay");
  const { reference, amountKobo } = booking.payment;
  if (usesFakePayments()) return `/dev/checkout?reference=${reference}`;
  try {
    return await startTransaction({
      email, amountKobo, reference,
      callbackUrl: `${appUrl()}/book/${tenant.slug}/done?code=${booking.code}`,
      subaccount: await getSubaccount(tenant.id),
    });
  } catch (error) {
    console.error("PAYMENT_START_FAILED", error);
    await releaseHold(tenant, booking.id);
    throw new UserError("We couldn't open the payment page. Try again in a moment.");
  }
}

const tenantIdFrom = (reference: string) => {
  const id = reference.split(".")[0];
  return isUuid(id) ? id : null;
};

type Outcome = "confirmed" | "needs_refund" | "already_handled" | "unknown";

/**
 * Records a successful payment. The webhook, the return page and the practice
 * checkout all call this, sometimes twice, so repeating it changes nothing.
 */
export async function recordPayment(paid: {
  reference: string; amountKobo: number; currency: string;
}): Promise<Outcome> {
  const tenantId = tenantIdFrom(paid.reference);
  if (!tenantId) return "unknown";

  const result = await withTenant(tenantId, async (db) => {
    // "for update" makes a second webhook wait until the first has finished.
    const row = (await db.query(
      `select p.id, p.status, p.amount_kobo, b.id as booking_id, b.status as booking_status,
              b.starts_at > now() as upcoming, c.name, c.email,
              t.id as tenant_id, t.name as salon, t.slug, t.timezone
       from payments p
       join bookings b on b.id = p.booking_id
       join customers c on c.id = b.customer_id
       join tenants t on t.id = p.tenant_id
       where p.reference = $1 for update of p, b`,
      [paid.reference],
    )).rows[0];
    if (!row) return { outcome: "unknown" as const };
    if (row.status !== "started") return { outcome: "already_handled" as const };

    let problem: string | null = null;
    if (paid.currency !== "NGN" || paid.amountKobo !== row.amount_kobo) {
      problem = `Unexpected amount: ${paid.currency} ${paid.amountKobo / 100}`;
    } else if (row.booking_status === "cancelled") {
      problem = "Paid after the booking was cancelled";
    } else if (row.booking_status === "expired" && !row.upcoming) {
      problem = "Paid after the appointment time";
    } else {
      // A late payment still wins the slot if nobody else took it.
      await db.query("savepoint confirming");
      try {
        await db.query(
          `update bookings set status = 'confirmed', hold_expires_at = null
           where id = $1 and status in ('pending', 'expired')`,
          [row.booking_id],
        );
      } catch (error) {
        if (!isPgError(error, EXCLUSION_VIOLATION)) throw error;
        await db.query("rollback to savepoint confirming");
        problem = "Paid too late, and the slot was taken";
      }
    }

    await db.query("update payments set status = $2, note = $3, paid_at = now() where id = $1", [
      row.id, problem ? "needs_refund" : "paid", problem,
    ]);
    const outcome: Outcome = problem ? "needs_refund" : "confirmed";
    return { outcome, row };
  });

  if (!result.row) return result.outcome;
  const { row } = result;
  if (result.outcome === "confirmed") {
    const tenant: Tenant = {
      id: row.tenant_id, name: row.salon, slug: row.slug, timezone: row.timezone,
    };
    await emailConfirmation(tenant, row.booking_id);
  } else {
    await sendEmail({
      to: row.email,
      subject: `About your payment to ${row.salon}`,
      text: `Hello ${row.name},\n\nWe received your payment, but couldn't confirm the booking. ${row.salon} has been told that you are due a refund. Contact them if you don't hear back.`,
    });
  }
  return result.outcome;
}

/** Asks Paystack directly, in case its webhook is slow or was lost. */
export async function checkWithPaystack(reference: string) {
  if (usesFakePayments()) return;
  try {
    const paid = await getTransaction(reference);
    if (paid.status === "success" && paid.reference === reference) {
      await recordPayment({ reference, amountKobo: paid.amount, currency: paid.currency });
    }
  } catch (error) {
    console.error("PAYMENT_CHECK_FAILED", error);
  }
}

export const getCheckout = (reference: string) => {
  const tenantId = tenantIdFrom(reference);
  if (!tenantId) return Promise.resolve(undefined);
  return withTenant(tenantId, async (db) =>
    (await db.query<{
      status: string; amount_kobo: number; code: string; service: string; salon: string; slug: string;
    }>(
      `select p.status, p.amount_kobo, b.public_code as code, s.name as service,
              t.name as salon, t.slug
       from payments p join bookings b on b.id = p.booking_id
       join services s on s.id = b.service_id join tenants t on t.id = p.tenant_id
       where p.reference = $1`,
      [reference],
    )).rows[0],
  );
};

// ---------- Owner's payments page ----------

export type PaymentRow = {
  id: string; booking_id: string; reference: string; amount_kobo: number;
  status: "paid" | "needs_refund" | "refunded"; note: string | null; paid_at: Date;
  customer: string; service: string;
};

export const listPayments = (member: Member) => {
  assertOwner(member);
  return withTenant(member.tenant.id, async (db) =>
    (await db.query<PaymentRow>(
      `select p.id, p.booking_id, p.reference, p.amount_kobo, p.status, p.note, p.paid_at,
              c.name as customer, s.name as service
       from payments p join bookings b on b.id = p.booking_id
       join customers c on c.id = b.customer_id join services s on s.id = b.service_id
       where p.status <> 'started'
       order by (p.status = 'needs_refund') desc, p.paid_at desc limit 200`,
    )).rows,
  );
};

/** The refund itself happens in the Paystack Dashboard. This records that it was done. */
export async function markRefunded(member: Member, paymentId: string) {
  assertOwner(member);
  await withTenant(member.tenant.id, (db) =>
    db.query("update payments set status = 'refunded' where id = $1 and status = 'needs_refund'", [
      paymentId,
    ]),
  );
}
