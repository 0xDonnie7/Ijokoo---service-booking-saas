import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { formatDateTime, formatMoney } from "@/lib/format";
import { refunded } from "@/server/actions/salon";
import { requireOwner } from "@/server/auth/session";
import { listPayments } from "@/server/services/payments";

export const metadata: Metadata = { title: "Payments" };

export default async function Payments() {
  const member = await requireOwner();
  const payments = await listPayments(member);
  const due = payments.filter((p) => p.status === "needs_refund");
  const others = payments.filter((p) => p.status !== "needs_refund");
  return (
    <div className="space-y-6">
      <h1>Payments</h1>
      {due.length > 0 && (
        <section className="space-y-3 rounded-3xl bg-amber-tint p-5">
          <h2>Refunds to make</h2>
          <p>Refund each one in your Paystack Dashboard, then mark it here.</p>
          <ul className="space-y-3">
            {due.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4">
                <div className="min-w-0">
                  <p className="font-medium">{formatMoney(p.amount_kobo)} to {p.customer}</p>
                  <p className="text-soft">{p.note}</p>
                  <p className="break-all text-sm text-soft">Reference: {p.reference}</p>
                </div>
                <ActionForm action={refunded}>
                  <input type="hidden" name="id" value={p.id} />
                  <SubmitButton className="btn-quiet" confirm="Have you already refunded this in Paystack?">Mark refunded</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
      {others.length === 0 ? (
        <p className="card text-soft">Online payments will show here.</p>
      ) : (
        <div className="overflow-x-auto rounded-3xl bg-white">
          <table className="w-full text-left">
            <thead className="border-b border-line text-sm text-soft">
              <tr>{["Paid", "Customer", "Service", "Amount", "Status"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {others.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap px-4 py-3">{formatDateTime(p.paid_at, member.tenant.timezone)}</td>
                  <td className="px-4 py-3"><Link className="link" href={`/dashboard/bookings/${p.booking_id}`}>{p.customer}</Link></td>
                  <td className="px-4 py-3">{p.service}</td>
                  <td className="px-4 py-3 tabular-nums">{formatMoney(p.amount_kobo)}</td>
                  <td className="px-4 py-3">{p.status === "paid" ? "Paid" : "Refunded"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
