import { z } from "zod";
import { WEEKDAYS } from "@/lib/format";

const text = (message: string, max = 120) => z.string().trim().min(1, message).max(max, message);
export const id = z.guid("Something is missing. Reload the page and try again.");
export const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
export const newPassword = z.string()
  .min(10, "Use at least 10 characters for the password.").max(200, "That password is too long.");
export const role = z.enum(["owner", "staff"]);

const timezone = z.string().refine((zone) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}, "Choose a time zone.");

export const signUp = z.object({
  name: text("Enter your name."), email, password: newPassword,
  salonName: text("Enter your salon's name.", 80), timezone,
});

export const service = z.object({
  name: text("Enter the service's name.", 80),
  durationMin: z.coerce.number("Enter the length in minutes.")
    .int("Enter whole minutes.").min(5, "Use at least 5 minutes.").max(600, "Use at most 600 minutes."),
  priceKobo: z.coerce.number("Enter the price in naira.")
    .min(0, "The price can't be negative.").max(10_000_000, "That price is too high.")
    .transform((naira) => Math.round(naira * 100))
    .refine((kobo) => kobo === 0 || kobo >= 5_000, "Use ₦50 or more, or 0 for free."),
});

export const settings = z.object({
  name: text("Enter your salon's name.", 80),
  timezone,
  subaccount: z.string().trim()
    .regex(/^(ACCT_[A-Za-z0-9]+)?$/, "A Paystack subaccount code starts with ACCT_.")
    .transform((code) => code || null),
});

export const booking = z.object({
  serviceId: id, staffId: id,
  startsAt: z.iso.datetime("Choose a time.").transform((at) => new Date(at)),
  name: text("Enter a name."), email,
  phone: z.string().trim().max(30, "That phone number is too long.").default(""),
});

export function readHours(input: Record<string, string>) {
  const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter opening and closing times.");
  return WEEKDAYS.flatMap((_, weekday) =>
    input[`open-${weekday}`]
      ? [{ weekday, opens: time.parse(input[`opens-${weekday}`]), closes: time.parse(input[`closes-${weekday}`]) }]
      : [],
  );
}
