import type { Metadata } from "next";
import Link from "next/link";
import { DayCalendar } from "@/components/day-calendar";
import { addDays, formatDate, isDate, localDate } from "@/lib/format";
import { requireMember } from "@/server/auth/session";
import { listDay } from "@/server/services/bookings";
import { listServices, listStaff } from "@/server/services/salon";

export const metadata: Metadata = { title: "Calendar" };

export default async function Calendar({ searchParams }: PageProps<"/dashboard">) {
  const member = await requireMember();
  const query = await searchParams;
  const today = localDate(new Date(), member.tenant.timezone);
  const date = isDate(query.date) ? query.date : today;
  const [bookings, everyone, services] = await Promise.all([
    listDay(member, date), listStaff(member.tenant.id), listServices(member.tenant.id, true),
  ]);
  const staff = member.role === "owner" ? everyone : everyone.filter((p) => p.id === member.id);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{formatDate(date, { weekday: "long", day: "numeric", month: "long" })}</h1>
          <p className="text-soft">
            {bookings.length === 0 ? "No bookings yet" : bookings.length === 1 ? "1 booking" : `${bookings.length} bookings`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-quiet" href={`/dashboard?date=${addDays(date, -1)}`}>Previous day</Link>
          {date !== today && <Link className="btn-quiet" href="/dashboard">Today</Link>}
          <Link className="btn-quiet" href={`/dashboard?date=${addDays(date, 1)}`}>Next day</Link>
          <Link className="btn" href="/dashboard/bookings/new">New booking</Link>
        </div>
      </div>
      {member.role === "owner" && services.length === 0 && (
        <p className="card">
          Customers can&apos;t book yet. <Link className="link" href="/dashboard/services">Add your first service</Link> to open your booking page.
        </p>
      )}
      <DayCalendar staff={staff} bookings={bookings} timezone={member.tenant.timezone}
        weekday={new Date(`${date}T00:00:00Z`).getUTCDay()} />
    </>
  );
}
