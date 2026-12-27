import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LogoMark } from "@/components/logo";
import { formatDateTime, formatMoney } from "@/lib/format";
import { findByCode } from "@/server/services/bookings";
import { checkWithPaystack } from "@/server/services/payments";
import { findTenant } from "@/server/services/salon";

export const metadata: Metadata = { title: "Your booking", referrer: "no-referrer" };

const MESSAGES: Record<string, [title: string, text: string]> = {
  confirmed: ["Your chair is booked", "We've emailed you the details."],
  completed: ["Thanks for coming", "This booking is complete."],
  no_show: ["This booking has passed", "Contact the salon if something isn't right."],
  cancelled: ["This booking was cancelled", "Contact the salon if you've already paid."],
  pending: ["Waiting for your payment", "If you've just paid, reload this page in a moment."],
  expired: ["This booking wasn't paid in time", "The time is open again. If you did pay, the salon will confirm or refund you."],
};

export default async function Done({ params, searchParams }: PageProps<"/book/[slug]/done">) {
  const tenant = await findTenant((await params).slug);
  const { code } = await searchParams;
  if (!tenant || typeof code !== "string") notFound();
  let booking = await findByCode(tenant, code);
  if (!booking) notFound();
  if (booking.payment_status === "started" && booking.reference) {
    await checkWithPaystack(booking.reference);
    booking = await findByCode(tenant, code);
  }
  const [title, text] = booking.payment_status === "needs_refund"
    ? ["You're due a refund", `We couldn't keep this booking. ${tenant.name} has been told to refund you.`]
    : MESSAGES[booking.status];
  const details = [
    ["Service", booking.service], ["With", booking.staff], ["Price", formatMoney(booking.price_kobo)],
  ];
  return (
    <main className="on-brand min-h-dvh bg-brand text-white">
      <div className="mx-auto max-w-md space-y-7 px-5 py-12">
        <LogoMark className="size-20" />
        <div className="space-y-2">
          <h1 className="text-5xl! leading-none!">{title}</h1>
          <p className="text-lg text-pale">{text}</p>
        </div>
        <div className="card space-y-5 p-6! text-ink">
          <div>
            <p className="font-display text-2xl font-bold tracking-[-0.015em]">{formatDateTime(booking.starts_at, tenant.timezone)}</p>
            <p className="text-soft">{tenant.name}</p>
          </div>
          <dl className="grid grid-cols-[5rem_1fr] gap-y-2 border-t-2 border-dashed border-line pt-5">
            {details.map(([label, value]) => (
              <div key={label} className="contents"><dt className="text-soft">{label}</dt><dd className="font-semibold">{value}</dd></div>
            ))}
          </dl>
        </div>
        <Link className="inline-block py-2 font-semibold underline underline-offset-4 hover:text-accent" href={`/book/${tenant.slug}`}>Make another booking</Link>
      </div>
    </main>
  );
}
