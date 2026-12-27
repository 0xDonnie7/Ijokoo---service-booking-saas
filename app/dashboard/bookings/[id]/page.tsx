import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/form";
import { Status } from "@/components/status";
import { formatDateTime, formatMoney, isUuid, localDate } from "@/lib/format";
import { changeStatus } from "@/server/actions/bookings";
import { requireMember } from "@/server/auth/session";
import { getBooking } from "@/server/services/bookings";

export const metadata: Metadata = { title: "Booking" };

const PAYMENT: Record<string, string> = {
  started: "Not paid yet", paid: "Paid online", needs_refund: "Refund due", refunded: "Refunded",
};

export default async function BookingPage({ params }: PageProps<"/dashboard/bookings/[id]">) {
  const member = await requireMember();
  const { id } = await params;
  const booking = isUuid(id) ? await getBooking(member, id) : undefined;
  if (!booking) notFound();
  const zone = member.tenant.timezone;
  const started = booking.starts_at <= new Date();
  const details = [
    ["When", formatDateTime(booking.starts_at, zone)],
    ["With", booking.staff],
    ["Price", formatMoney(booking.price_kobo)],
    ["Payment", booking.payment_status ? PAYMENT[booking.payment_status] : "At the salon"],
    ["Email", booking.customer_email],
    ["Phone", booking.customer_phone || "Not given"],
  ];

  return (
    <div className="max-w-xl space-y-5">
      <p><Link className="link" href={`/dashboard?date=${localDate(booking.starts_at, zone)}`}>Back to calendar</Link></p>
      <div className="card space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1>{booking.customer}</h1>
            <p className="text-soft">{booking.service}</p>
          </div>
          <Status value={booking.status} />
        </div>
        <dl className="grid grid-cols-[6rem_1fr] gap-y-2">
          {details.map(([label, value]) => (
            <div key={label} className="contents"><dt className="text-soft">{label}</dt><dd className="break-words">{value}</dd></div>
          ))}
        </dl>
        {(booking.status === "confirmed" || booking.status === "pending") && (
          <ActionForm action={changeStatus} className="flex flex-wrap gap-2 border-t border-line pt-5">
            <input type="hidden" name="id" value={booking.id} />
            {started && booking.status === "confirmed" && (
              <>
                <SubmitButton name="status" value="completed">Mark completed</SubmitButton>
                <SubmitButton className="btn-quiet" name="status" value="no_show">Customer didn&apos;t come</SubmitButton>
              </>
            )}
            <SubmitButton className="btn-danger" name="status" value="cancelled"
              confirm="Cancel this booking and email the customer?">Cancel booking</SubmitButton>
          </ActionForm>
        )}
      </div>
    </div>
  );
}
