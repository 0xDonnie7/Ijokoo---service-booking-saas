import { beforeAll, expect, test } from "vitest";
import { withoutTenant, withTenant } from "@/server/db";
import { createBooking, getBooking, setBookingStatus } from "@/server/services/bookings";
import { bookingFor, makeSalon, slotsFor, type Salon } from "./helpers";

let a: Salon;
let b: Salon;
let bookingInB: string;

beforeAll(async () => {
  a = await makeSalon();
  b = await makeSalon();
  bookingInB = (await createBooking(b.tenant, bookingFor(b, (await slotsFor(b))[0]), true)).id;
});

const PRIVATE_TABLES = [
  "tenant_settings", "staff_hours", "services", "customers", "bookings", "payments", "memberships",
];

test.each(PRIVATE_TABLES)("salon A sees no %s rows from salon B", async (table) => {
  const inA = await withTenant(a.tenant.id, (db) =>
    db.query(`select 1 from ${table} where tenant_id = $1`, [b.tenant.id]));
  const inB = await withTenant(b.tenant.id, (db) => db.query(`select 1 from ${table}`));
  expect(inA.rowCount).toBe(0);
  expect(inB.rowCount).toBeGreaterThan(0);
});

test("without a chosen salon, nothing is visible", async () => {
  for (const table of PRIVATE_TABLES) {
    const { rowCount } = await withoutTenant((db) => db.query(`select 1 from ${table}`));
    expect(rowCount).toBe(0);
  }
});

test("salon A can't change, delete or add rows in salon B", async () => {
  await withTenant(a.tenant.id, async (db) => {
    const changed = await db.query("update services set price_kobo = 1 where id = $1", [b.service.id]);
    const removed = await db.query("delete from bookings where id = $1", [bookingInB]);
    const renamed = await db.query("update tenants set name = 'x' where id = $1", [b.tenant.id]);
    expect([changed.rowCount, removed.rowCount, renamed.rowCount]).toEqual([0, 0, 0]);
  });
  await expect(withTenant(a.tenant.id, (db) => db.query(
    "insert into services (tenant_id, name, duration_min, price_kobo) values ($1, 'x', 30, 0)",
    [b.tenant.id],
  ))).rejects.toThrow(/row-level security/);
});

test("a booking can't use another salon's staff member", async () => {
  const [startsAt] = await slotsFor(a);
  await expect(createBooking(a.tenant, { ...bookingFor(a, startsAt), staffId: b.owner.id }, true))
    .rejects.toThrow();
});

test("an owner can't open or cancel another salon's booking", async () => {
  expect(await getBooking(a.owner, bookingInB)).toBeUndefined();
  await expect(setBookingStatus(a.owner, bookingInB, "cancelled")).rejects.toThrow();
});
