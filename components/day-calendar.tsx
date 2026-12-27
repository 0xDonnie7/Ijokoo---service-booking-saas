import Link from "next/link";
import { Initial } from "@/components/initial";
import { formatTime, localMinutes, STATUS_LABELS } from "@/lib/format";
import type { Booking } from "@/server/services/bookings";
import type { StaffMember } from "@/server/services/salon";

const PX_PER_MINUTE = 1.3;
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const COLOURS: Record<string, string> = {
  confirmed: "border-brand bg-brand text-white",
  completed: "border-leaf-tint bg-leaf-tint",
  pending: "border-amber border-dashed bg-amber-tint",
  no_show: "border-line bg-ground",
};

/** One column per person. Shaded areas are outside that person's hours. */
export function DayCalendar({ staff, bookings, weekday, timezone }: {
  staff: StaffMember[]; bookings: Booking[]; weekday: number; timezone: string;
}) {
  const hoursOf = (person: StaffMember) => {
    const h = person.hours.find((x) => x.weekday === weekday);
    return h ? { from: toMinutes(h.opens), to: toMinutes(h.closes) } : null;
  };
  const spans = [
    ...staff.map(hoursOf).filter((h) => h !== null),
    ...bookings.map((b) => {
      const from = localMinutes(b.starts_at, timezone);
      return { from, to: Math.min(1440, from + (b.ends_at.getTime() - b.starts_at.getTime()) / 60_000) };
    }),
  ];
  const first = Math.floor(Math.min(540, ...spans.map((s) => s.from)) / 60) * 60;
  const last = Math.ceil(Math.max(1020, ...spans.map((s) => s.to)) / 60) * 60;
  const hours = Array.from({ length: (last - first) / 60 }, (_, i) => first + i * 60);
  const y = (minute: number) => (minute - first) * PX_PER_MINUTE;

  return (
    <div className="overflow-x-auto rounded-3xl bg-white">
      <div className="flex min-w-fit">
        <div className="sticky left-0 z-20 w-14 shrink-0 border-r border-line bg-white" aria-hidden>
          <div className="h-16 border-b border-line" />
          <div className="relative" style={{ height: y(last) }}>
            {hours.map((h) => (
              <span key={h} className="absolute right-2 text-xs tabular-nums text-soft" style={{ top: y(h) + 3 }}>
                {String(h / 60).padStart(2, "0")}:00
              </span>
            ))}
          </div>
        </div>
        {staff.map((person) => {
          const open = hoursOf(person);
          return (
            <section key={person.id} aria-label={person.name} className="min-w-44 flex-1 border-r border-line last:border-r-0">
              <h2 className="flex h-16 items-center gap-2.5 border-b border-line px-3 text-base!">
                <Initial name={person.name} />{person.name}
              </h2>
              <div className="relative bg-ground" style={{ height: y(last) }}>
                {open && <div className="absolute inset-x-0 bg-white" style={{ top: y(open.from), height: y(open.to) - y(open.from) }} />}
                {hours.map((h) => <div key={h} className="absolute inset-x-0 border-t border-line/70" style={{ top: y(h) }} />)}
                {bookings.filter((b) => b.staff_id === person.id).map((b) => (
                  <Link key={b.id} href={`/dashboard/bookings/${b.id}`}
                    className={`absolute inset-x-1.5 z-10 overflow-hidden rounded-xl border-2 px-2.5 py-1 text-sm leading-tight hover:brightness-95 ${COLOURS[b.status]}`}
                    style={{
                      top: y(localMinutes(b.starts_at, timezone)) + 1,
                      height: Math.max(22, ((b.ends_at.getTime() - b.starts_at.getTime()) / 60_000) * PX_PER_MINUTE - 2),
                    }}>
                    <span className="font-bold"><span className="tabular-nums">{formatTime(b.starts_at, timezone)}</span> {b.customer}</span>{" "}
                    <span className={`${b.ends_at.getTime() - b.starts_at.getTime() > 35 * 60_000 ? "block" : ""}`}>{b.service}{b.status !== "confirmed" && ` · ${STATUS_LABELS[b.status]}`}</span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
