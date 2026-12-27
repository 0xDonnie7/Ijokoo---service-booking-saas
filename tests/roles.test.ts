import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import { addDays } from "@/lib/format";
import { listMemberships, type Member } from "@/server/auth/member";
import { acceptInvite, inviteMember, logIn } from "@/server/services/accounts";
import {
  createBooking, getBooking, listDay, setBookingStatus,
} from "@/server/services/bookings";
import { listPayments } from "@/server/services/payments";
import {
  addService, listInvites, removeStaff, setHours, updateSettings,
} from "@/server/services/salon";
import { bookingFor, makeSalon, nextMonday, slotsFor, type Salon } from "./helpers";

let salon: Salon;
let staff: Member;
let token: string;
const email = `${randomUUID()}@example.com`;

beforeAll(async () => {
  salon = await makeSalon();
  token = (await inviteMember(salon.owner, email, "staff")).split("/invite/")[1];
  const { userId } = await acceptInvite(token, "Chidi Staff", "another password");
  [staff] = await listMemberships(userId);
});

test("an invite gives the chosen role and works once", async () => {
  expect(staff.role).toBe("staff");
  expect(staff.tenant.id).toBe(salon.tenant.id);
  await expect(acceptInvite(token, "Someone", "third password")).rejects.toThrow(/expired/);
});

test("passwords are checked", async () => {
  await expect(logIn(email, "another password")).resolves.toBe(staff.userId);
  await expect(logIn(email, "wrong")).rejects.toThrow(/don't match/);
  await expect(logIn("nobody@example.com", "wrong")).rejects.toThrow(/don't match/);
});

test("joining a second salon needs the account's own password", async () => {
  const other = await makeSalon();
  const invite = (await inviteMember(other.owner, email, "staff")).split("/invite/")[1];
  await expect(acceptInvite(invite, "", "not my password")).rejects.toThrow(/don't match/);
  await acceptInvite(invite, "", "another password");
  expect(await listMemberships(staff.userId)).toHaveLength(2);
});

test("staff are refused owner actions", async () => {
  const attempts = [
    async () => addService(staff, { name: "x", durationMin: 30, priceKobo: 0 }),
    async () => inviteMember(staff, "x@example.com", "owner"),
    async () => setHours(staff, staff.id, []),
    async () => removeStaff(staff, salon.owner.id),
    async () => updateSettings(staff, { name: "x", timezone: "UTC", subaccount: null }),
    async () => listPayments(staff),
    async () => listInvites(staff),
  ];
  for (const attempt of attempts) await expect(attempt()).rejects.toThrow(/Only the salon owner/);
});

test("staff see and change only their own bookings", async () => {
  const date = nextMonday();
  const [startsAt] = await slotsFor(salon, date);
  const owners = await createBooking(salon.tenant, bookingFor(salon, startsAt), false);
  const own = await createBooking(
    salon.tenant, { ...bookingFor(salon, startsAt), staffId: staff.id }, false);

  expect((await listDay(staff, date)).map((x) => x.id)).toEqual([own.id]);
  expect(await listDay(salon.owner, date)).toHaveLength(2);
  expect(await listDay(salon.owner, addDays(date, 1))).toHaveLength(0);
  expect(await getBooking(staff, owners.id)).toBeUndefined();
  await expect(setBookingStatus(staff, owners.id, "cancelled")).rejects.toThrow();
  await expect(removeStaff(salon.owner, staff.id)).rejects.toThrow(/upcoming bookings/);

  await setBookingStatus(staff, own.id, "cancelled");
  await removeStaff(salon.owner, staff.id);
  expect((await listMemberships(staff.userId)).map((m) => m.tenant.id)).not.toContain(salon.tenant.id);
});
