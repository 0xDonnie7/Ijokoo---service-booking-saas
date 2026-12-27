import { createHmac } from "node:crypto";
import { expect, test } from "vitest";
import { isFromPaystack } from "@/server/paystack/signature";
import { createBooking, findByCode, setBookingStatus } from "@/server/services/bookings";
import { listPayments, recordPayment } from "@/server/services/payments";
import { asDatabaseOwner, bookingFor, makeSalon, slotsFor } from "./helpers";

async function paidBooking() {
  const salon = await makeSalon();
  const [startsAt] = await slotsFor(salon);
  const booking = await createBooking(salon.tenant, bookingFor(salon, startsAt), true);
  const paid = { ...booking.payment!, currency: "NGN" };
  return { salon, startsAt, booking, paid };
}

const expire = (id: string) => asDatabaseOwner(
  "update bookings set status = 'expired', hold_expires_at = null where id = $1", [id]);

test("a payment confirms the booking, and repeated webhooks change nothing", async () => {
  const { salon, booking, paid } = await paidBooking();
  expect((await findByCode(salon.tenant, booking.code)).status).toBe("pending");
  const outcomes = await Promise.all([1, 2, 3].map(() => recordPayment(paid)));
  expect(outcomes.sort()).toEqual(["already_handled", "already_handled", "confirmed"]);
  expect((await findByCode(salon.tenant, booking.code)).status).toBe("confirmed");
});

test("a wrong amount or currency never confirms a booking", async () => {
  for (const change of [{ amountKobo: 100 }, { currency: "GHS" }]) {
    const { salon, booking, paid } = await paidBooking();
    expect(await recordPayment({ ...paid, ...change })).toBe("needs_refund");
    expect((await findByCode(salon.tenant, booking.code)).status).toBe("pending");
  }
});

test("a late payment is confirmed if the slot is still free", async () => {
  const { booking, paid } = await paidBooking();
  await expire(booking.id);
  expect(await recordPayment(paid)).toBe("confirmed");
});

test("a late payment is flagged for refund if the slot was taken", async () => {
  const { salon, startsAt, booking, paid } = await paidBooking();
  await expire(booking.id);
  await createBooking(salon.tenant, bookingFor(salon, startsAt), true);
  expect(await recordPayment(paid)).toBe("needs_refund");
  expect((await listPayments(salon.owner))[0]).toMatchObject({ status: "needs_refund" });
});

test("cancelling a paid booking flags the refund", async () => {
  const { salon, booking, paid } = await paidBooking();
  await recordPayment(paid);
  await setBookingStatus(salon.owner, booking.id, "cancelled");
  expect((await listPayments(salon.owner))[0].status).toBe("needs_refund");
});

test("unknown references are ignored", async () => {
  expect(await recordPayment({ reference: "nope", amountKobo: 1, currency: "NGN" })).toBe("unknown");
});

test("webhook signatures", () => {
  const sign = (key: string, text: string) => createHmac("sha512", key).update(text).digest("hex");
  const body = '{"event":"charge.success"}';
  const now = 1_760_270_400;
  const good = sign("whsec_new", `${now}.${body}`);
  const keys = { webhookSecret: "whsec_new", secretKey: "sk_test_1" };
  const check = (current: string | null, deprecated: string | null = null, k: object = keys, b = body) =>
    isFromPaystack(b, { current, deprecated }, k, now);

  expect(check(`t=${now},v1=whk_1:${good}`)).toBe(true);
  expect(check(`t=${now},v1=whk_0:${"0".repeat(128)},v1=whk_1:${good}`)).toBe(true);
  expect(check(`t=${now},v1=whk_1:${good}`, null, keys, `${body} `)).toBe(false);
  expect(check(`t=${now - 301},v1=whk_1:${sign("whsec_new", `${now - 301}.${body}`)}`)).toBe(false);
  expect(check(null)).toBe(false);

  // The deprecated header counts only when no signing secret is set.
  const old = sign("sk_test_1", body);
  expect(check(null, old)).toBe(false);
  expect(check(null, old, { secretKey: "sk_test_1" })).toBe(true);
  expect(check(null, "bad", { secretKey: "sk_test_1" })).toBe(false);
  expect(check(null, old, {})).toBe(false);
});
