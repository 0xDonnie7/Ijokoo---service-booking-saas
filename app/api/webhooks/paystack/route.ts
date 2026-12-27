import { isFromPaystack } from "@/server/paystack/signature";
import { recordPayment } from "@/server/services/payments";

export async function POST(request: Request) {
  const body = await request.text(); // the signature covers the exact bytes, so read before parsing
  const genuine = isFromPaystack(
    body,
    {
      current: request.headers.get("paystack-signature"),
      deprecated: request.headers.get("x-paystack-signature"),
    },
    {
      webhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET,
      secretKey: process.env.PAYSTACK_SECRET_KEY,
    },
  );
  if (!genuine) return new Response("Bad signature", { status: 401 });

  const event = JSON.parse(body);
  if (event.event === "charge.success") {
    const outcome = await recordPayment({
      reference: String(event.data.reference),
      amountKobo: Number(event.data.amount),
      currency: String(event.data.currency),
    });
    console.log("PAYSTACK_WEBHOOK", outcome, event.data.reference);
  }
  return new Response("OK"); // anything else would make Paystack send it again
}
