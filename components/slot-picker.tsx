import Link from "next/link";
import {
  addDays, formatDate, formatMoney, formatTime, isDate, isUuid, localDate, localMinutes,
} from "@/lib/format";
import { Initial } from "@/components/initial";
import type { Tenant } from "@/server/auth/member";
import { listSlots } from "@/server/services/bookings";
import { listServices, listStaff } from "@/server/services/salon";

export type PickerQuery = Record<string, string | string[] | undefined>;
const DAYS_SHOWN = 14;
const PARTS = [
  { name: "Morning", from: 0, to: 720 },
  { name: "Afternoon", from: 720, to: 1020 },
  { name: "Evening", from: 1020, to: 1440 },
];

/**
 * Service, person, day and time. Each choice is a normal link that adds to the
 * address, so it works without JavaScript and the Back button does what you expect.
 */
export async function SlotPicker({ tenant, base, query, isPublic, onlyStaffId, children }: {
  tenant: Tenant; base: string; query: PickerQuery; isPublic: boolean; onlyStaffId?: string;
  children: (choice: {
    serviceId: string; staffId: string; startsAt: string; service: string; staff: string;
    priceKobo: number; // what the customer pays online now, or 0
  })
    => React.ReactNode;
}) {
  const [services, everyone] = await Promise.all([listServices(tenant.id, true), listStaff(tenant.id)]);
  const people = everyone.filter((p) => p.hours.length > 0 && (!onlyStaffId || p.id === onlyStaffId));

  if (services.length === 0 || people.length === 0) {
    return (
      <p className="card">
        {isPublic ? "This salon isn't taking online bookings yet."
          : "Add at least one service and set someone's working hours first."}
      </p>
    );
  }

  const service = isUuid(query.service) ? services.find((s) => s.id === query.service) : undefined;
  const person = people.length === 1 ? people[0] : people.find((p) => p.id === query.staff);
  const today = localDate(new Date(), tenant.timezone);
  const last = addDays(today, DAYS_SHOWN - 1);
  const date = isDate(query.date) && query.date >= today && query.date <= last ? query.date : today;
  const slots = service && person
    ? await listSlots(tenant, {
        staffId: person.id, durationMin: service.duration_min, date, isPublic,
      })
    : [];
  const startsAt = slots.map((s) => s.toISOString()).find((s) => s === query.time);

  const href = (changes: Record<string, string>) => {
    const now = { service: service?.id, staff: person?.id, date, ...changes };
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(now)) if (value) params.set(key, value);
    return `${base}?${params}`;
  };
  const choice = (chosen: boolean) =>
    `rounded-2xl border-2 px-4 py-3 ${chosen ? "border-brand bg-brand-tint" : "border-line bg-white hover:border-brand"}`;

  return (
    <div className="space-y-8">
      <section aria-labelledby="pick-service" className="space-y-3">
        <h2 id="pick-service">Choose a service</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {services.map((s) => (
            <li key={s.id}>
              <Link scroll={false} href={href({ service: s.id })} aria-current={s.id === service?.id || undefined}
                className={`flex justify-between gap-4 ${choice(s.id === service?.id)}`}>
                <span>
                  <span className="block font-bold">{s.name}</span>
                  <span className="text-sm text-soft">{s.duration_min} min</span>
                </span>
                <span className="font-bold tabular-nums">
                  {s.price_kobo ? formatMoney(s.price_kobo) : "Free"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {service && people.length > 1 && (
        <section aria-labelledby="pick-person" className="space-y-3">
          <h2 id="pick-person">Choose who you want</h2>
          <ul className="flex flex-wrap gap-2">
            {people.map((p) => (
              <li key={p.id}>
                <Link scroll={false} href={href({ staff: p.id })} aria-current={p.id === person?.id || undefined}
                  className={`flex items-center gap-2.5 rounded-full! py-1.5! pl-1.5! font-semibold ${choice(p.id === person?.id)}`}>
                  <Initial name={p.name} />{p.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {service && person && (
        <section aria-labelledby="pick-time" className="space-y-3">
          <h2 id="pick-time">Choose a day and time</h2>
          <ul className="flex gap-2 overflow-x-auto pb-2">
            {Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i)).map((day) => (
              <li key={day}>
                <Link scroll={false} href={href({ date: day })} aria-current={day === date || undefined}
                  className={`block w-16 px-0! text-center ${choice(day === date)}`}>
                  <span className="block text-sm text-soft">{formatDate(day, { weekday: "short" })}</span>
                  <span className="block text-xl font-bold tabular-nums">{Number(day.slice(8))}</span>
                  <span className="block text-sm text-soft">{formatDate(day, { month: "short" })}</span>
                </Link>
              </li>
            ))}
          </ul>
          {slots.length === 0 ? (
            <p className="text-soft">
              No free times on {formatDate(date, { weekday: "long", day: "numeric", month: "long" })}. Try another day.
            </p>
          ) : (
            PARTS.map((part) => {
              const times = slots.filter((slot) => {
                const minute = localMinutes(slot, tenant.timezone);
                return minute >= part.from && minute < part.to;
              });
              return times.length > 0 && (
                <div key={part.name} className="space-y-2">
                  <h3 className="font-semibold text-soft">{part.name}</h3>
                  <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {times.map((slot) => {
                      const time = slot.toISOString();
                      const chosen = time === startsAt;
                      return (
                        <li key={time}>
                          <Link scroll={false} href={href({ time })} aria-current={chosen || undefined}
                            className={`flex min-h-12 items-center justify-center rounded-xl border-2 font-semibold tabular-nums ${chosen ? "border-accent bg-accent" : "border-line bg-white hover:border-brand"}`}>
                            {formatTime(slot, tenant.timezone)}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })
          )}
        </section>
      )}

      {service && person && startsAt && children({
        serviceId: service.id, staffId: person.id, startsAt, service: service.name, staff: person.name,
        priceKobo: isPublic ? service.price_kobo : 0,
      })}
    </div>
  );
}
