import { createHmac } from "node:crypto";
import { safeEqual } from "@/server/auth/tokens";

const TOLERANCE_SECONDS = 300;
const hmac = (key: string, body: string) => createHmac("sha512", key).update(body).digest("hex");

/**
 * Checks that a webhook really came from Paystack. Pass the raw request body.
 * With a signing secret (whsec_...), only the current Paystack-Signature header
 * is accepted. Without one, it falls back to the deprecated X-Paystack-Signature.
 */
export function isFromPaystack(
  rawBody: string,
  headers: { current: string | null; deprecated: string | null },
  keys: { webhookSecret?: string; secretKey?: string },
  nowSeconds = Date.now() / 1000,
) {
  if (keys.webhookSecret) {
    const fields = (headers.current ?? "").split(",").map((field) => field.trim());
    const time = fields.find((f) => f.startsWith("t="))?.slice(2) ?? "";
    if (!/^\d+$/.test(time) || Math.abs(nowSeconds - Number(time)) > TOLERANCE_SECONDS) return false;
    const expected = hmac(keys.webhookSecret, `${time}.${rawBody}`);
    // There are two v1 values while a secret is being replaced. Either may match.
    return fields
      .filter((f) => f.startsWith("v1="))
      .some((f) => safeEqual(f.slice(f.indexOf(":") + 1), expected));
  }
  if (!keys.secretKey || !headers.deprecated) return false;
  return safeEqual(headers.deprecated, hmac(keys.secretKey, rawBody));
}
