import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/form";
import { formatMoney } from "@/lib/format";
import { payFake } from "@/server/actions/bookings";
import { usesFakePayments } from "@/server/config";
import { getCheckout } from "@/server/services/payments";

/** Stands in for Paystack when PAYMENTS_MODE=fake. */
export default async function PracticeCheckout({ searchParams }: PageProps<"/dev/checkout">) {
  const { reference } = await searchParams;
  if (!usesFakePayments() || typeof reference !== "string") notFound();
  const checkout = await getCheckout(reference);
  if (!checkout) notFound();
  return (
    <main className="mx-auto max-w-md p-4 py-12 sm:p-6">
      <form action={payFake} className="card space-y-5 sm:p-7">
        <p className="rounded-lg bg-amber-tint px-3 py-2 text-amber">Practice checkout. No real money moves.</p>
        <div>
          <h1>{formatMoney(checkout.amount_kobo)}</h1>
          <p className="text-soft">{checkout.service} at {checkout.salon}</p>
        </div>
        <input type="hidden" name="reference" value={reference} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton name="result" value="paid">Pay now</SubmitButton>
          <SubmitButton className="btn-quiet" name="result" value="unpaid">Leave without paying</SubmitButton>
        </div>
      </form>
    </main>
  );
}
