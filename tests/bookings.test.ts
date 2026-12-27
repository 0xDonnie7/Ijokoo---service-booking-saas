import { expect, test } from "vitest";
import { createBooking, setBookingStatus } from "@/server/services/bookings";
import { runJobs } from "@/server/services/jobs";
import { setHours } from "@/server/services/salon";
import { asDatabaseOwner, bookingFor, makeSalon, nextMonday, slotsFor } from "./helpers";

test("ten people booking one slot at once gives one booking", async () => {
  const salon = await makeSalon();
  const [startsAt] = await slotsFor(salon);
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () => createBooking(salon.tenant, bookingFor(salon, startsAt), true)));
  const failed = results.filter((r) => r.status === "rejected");
  expect(failed).toHaveLength(9);
  for (const f of failed) expect(f.reason.message).toMatch(/just been taken/);
});

test("the database itself refuses overlapping bookings", async () => {
  const salon = await makeSalon();
  const [startsAt] = await slotsFor(salon);
  await createBooking(salon.tenant, bookingFor(salon, startsAt), true);
  await expect(asDatabaseOwner(
    `insert into bookings (tenant_id, service_id, staff_id, customer_id, starts_at, ends_at,
                           status, price_kobo, public_code)
     select tenant_id, service_id, staff_id, customer_id, starts_at + interval '10 minutes',
            ends_at + interval '10 minutes', 'confirmed', price_kobo, 'overlap'
     from bookings where tenant_id = $1`, [salon.tenant.id],
  )).rejects.toThrow(/no_double_booking/);
});

test("free times follow the salon's hours and time zone, and skip taken ones", async () => {
  const salon = await makeSalon();
  const date = nextMonday();
  const slots = await slotsFor(salon, date);
  // 9:00 to 18:00 in Lagos is 08:00 to 17:00 UTC. The last 45-minute slot is at 17:15 local.
  expect(slots[0].toISOString()).toBe(`${date}T08:00:00.000Z`);
  expect(slots.at(-1)!.toISOString()).toBe(`${date}T16:15:00.000Z`);

  await createBooking(salon.tenant, bookingFor(salon, slots[4]), true); // 10:00 to 10:45
  const left = (await slotsFor(salon, date)).map((s) => s.toISOString().slice(11, 16));
  expect(left).toContain("08:15"); // ends exactly as the booking starts
  expect(left).not.toContain("08:30");
  expect(left).not.toContain("09:30");
  expect(left).toContain("09:45"); // starts exactly as the booking ends

  await setHours(salon.owner, salon.owner.id, []);
  expect(await slotsFor(salon, date)).toHaveLength(0);
});

test("times outside working hours are refused", async () => {
  const salon = await makeSalon();
  const night = new Date(`${nextMonday()}T02:00:00Z`);
  await expect(createBooking(salon.tenant, bookingFor(salon, night), true)).rejects.toThrow();
});

test("an unpaid hold frees the slot after it expires", async () => {
  const salon = await makeSalon();
  const [startsAt] = await slotsFor(salon);
  const first = await createBooking(salon.tenant, bookingFor(salon, startsAt), true);
  await asDatabaseOwner(
    "update bookings set hold_expires_at = now() - interval '1 minute' where id = $1", [first.id]);
  await expect(createBooking(salon.tenant, bookingFor(salon, startsAt), true)).resolves.toBeTruthy();
});

test("cancelling frees the slot, and future bookings can't be completed", async () => {
  const salon = await makeSalon(0);
  const [startsAt] = await slotsFor(salon);
  const free = await createBooking(salon.tenant, bookingFor(salon, startsAt), true);
  expect(free.payment).toBeNull();
  await expect(setBookingStatus(salon.owner, free.id, "completed")).rejects.toThrow();
  await setBookingStatus(salon.owner, free.id, "cancelled");
  await expect(createBooking(salon.tenant, bookingFor(salon, startsAt), true)).resolves.toBeTruthy();
});

test("the timed job sends each reminder once", async () => {
  const salon = await makeSalon(0);
  const [startsAt] = await slotsFor(salon);
  const { id } = await createBooking(salon.tenant, bookingFor(salon, startsAt), true);
  await asDatabaseOwner(
    `update bookings set starts_at = now() + interval '5 hours', ends_at = now() + interval '6 hours',
     created_at = now() - interval '1 day' where id = $1`, [id]);
  expect((await runJobs()).reminders).toBe(1);
  expect((await runJobs()).reminders).toBe(0);
});
