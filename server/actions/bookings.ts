"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/form";
import { clientIp, limit } from "@/server/auth/rate-limit";
import { requireMember } from "@/server/auth/session";
import { usesFakePayments } from "@/server/config";
import { UserError } from "@/server/errors";
import { createBooking, setBookingStatus } from "@/server/services/bookings";
import { getCheckout, openCheckout, recordPayment } from "@/server/services/payments";
import { findTenant } from "@/server/services/salon";
import * as inputs from "./inputs";
import { run } from "./run";

/** Used by customers, who don't sign in. The salon comes from the page address. */
export async function bookPublic(_: FormState, form: FormData) {
  return run(form, async (input) => {
    const { name, email, phone, ...choice } = inputs.booking.parse(input);
    await limit(`book:${await clientIp()}`, 20, 60);
    const tenant = await findTenant(input.slug ?? "");
    if (!tenant) throw new UserError("We couldn't find that salon.");
    const booking = await createBooking(tenant, { ...choice, customer: { name, email, phone } }, true);
    redirect(
      booking.payment
        ? await openCheckout(tenant, booking, email)
        : `/book/${tenant.slug}/done?code=${booking.code}`,
    );
  });
}

/** Used by the salon's own team for phone and walk-in customers. No online payment. */
export async function bookForCustomer(_: FormState, form: FormData) {
  return run(form, async (input) => {
    const member = await requireMember();
    const { name, email, phone, ...choice } = inputs.booking.parse(input);
    if (member.role !== "owner" && choice.staffId !== member.id) {
      throw new UserError("You can only add bookings to your own calendar.");
    }
    const booking = await createBooking(
      member.tenant, { ...choice, customer: { name, email, phone } }, false);
    redirect(`/dashboard/bookings/${booking.id}`);
  });
}

export async function changeStatus(_: FormState, form: FormData) {
  return run(form, async (input) => {
    const status = input.status;
    if (status !== "completed" && status !== "cancelled" && status !== "no_show") {
      throw new UserError("Choose what to change.");
    }
    await setBookingStatus(await requireMember(), inputs.id.parse(input.id), status);
    revalidatePath("/dashboard", "layout");
  });
}

/** The practice checkout, for trying the app without a Paystack account. */
export async function payFake(form: FormData) {
  if (!usesFakePayments()) throw new Error("The practice checkout is turned off");
  const reference = String(form.get("reference"));
  const checkout = await getCheckout(reference);
  if (!checkout) redirect("/");
  if (form.get("result") === "paid") {
    await recordPayment({ reference, amountKobo: checkout.amount_kobo, currency: "NGN" });
  }
  redirect(`/book/${checkout.slug}/done?code=${checkout.code}`);
}
