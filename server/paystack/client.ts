const API = "https://api.paystack.co";

async function call(path: string, body?: unknown) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");
  const response = await fetch(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.status) {
    throw new Error(`Paystack ${path} failed (${response.status}): ${json?.message ?? "no message"}`);
  }
  return json.data;
}

/** Returns the Paystack page where the customer pays. */
export async function startTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  subaccount?: string | null;
}): Promise<string> {
  const data = await call("/transaction/initialize", {
    email: input.email,
    amount: String(input.amountKobo),
    currency: "NGN",
    reference: input.reference,
    callback_url: input.callbackUrl,
    ...(input.subaccount ? { subaccount: input.subaccount } : {}),
  });
  return data.authorization_url;
}

export async function getTransaction(
  reference: string,
): Promise<{ status: string; amount: number; currency: string; reference: string }> {
  return call(`/transaction/verify/${encodeURIComponent(reference)}`);
}
