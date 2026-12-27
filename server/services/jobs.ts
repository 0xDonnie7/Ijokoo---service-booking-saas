import { formatDateTime } from "@/lib/format";
import { withoutTenant, withTenant } from "@/server/db";
import { sendEmail } from "@/server/email";
import type { Tenant } from "@/server/auth/member";
import { releaseExpiredHolds } from "./bookings";

/** Runs every few minutes. EventBridge calls it through /api/jobs/run. */
export async function runJobs() {
  const tenants = await withoutTenant(async (db) => {
    await db.query("delete from sessions where expires_at < now()");
    await db.query("delete from password_resets where expires_at < now()");
    await db.query("delete from rate_limits where window_ends < now()");
    return (await db.query<Tenant>("select id, name, slug, timezone from tenants")).rows;
  });

  const totals = { released: 0, reminders: 0, failedSalons: 0 };
  for (const tenant of tenants) {
    // One salon at a time, so a problem in one doesn't stop the others.
    try {
      const due = await withTenant(tenant.id, async (db) => {
        totals.released += (await releaseExpiredHolds(db)).rowCount ?? 0;
        // Marking and reading in one step means two runs can't send the same reminder.
        return (await db.query<{ email: string; name: string; service: string; starts_at: Date }>(
          `update bookings b set reminder_sent_at = now()
           from customers c, services s
           where c.id = b.customer_id and s.id = b.service_id
             and b.status = 'confirmed' and b.reminder_sent_at is null
             and b.starts_at between now() and now() + interval '24 hours'
             and b.created_at < now() - interval '2 hours'
           returning c.email, c.name, s.name as service, b.starts_at`,
        )).rows;
      });
      for (const booking of due) {
        await sendEmail({
          to: booking.email,
          subject: `Reminder: ${booking.service} at ${tenant.name}`,
          text: `Hello ${booking.name},\n\nYour ${booking.service} booking at ${tenant.name} is on ${formatDateTime(booking.starts_at, tenant.timezone)}.\n\nSee you then.`,
        });
      }
      totals.reminders += due.length;
    } catch (error) {
      totals.failedSalons += 1;
      console.error("JOB_FAILED", tenant.id, error);
    }
  }
  return totals;
}
