import { ZodError } from "zod";
import type { FormState } from "@/components/form";
import { UserError } from "@/server/errors";

/**
 * Runs a form action and turns expected problems into a message on the form.
 * Anything unexpected is thrown on, so it reaches the log and the error page.
 */
export async function run(
  form: FormData, work: (input: Record<string, string>) => Promise<string | void>,
): Promise<FormState> {
  const input: Record<string, string> = {};
  for (const [key, value] of form) if (typeof value === "string") input[key] = value;
  try {
    return { ok: (await work(input)) ?? undefined };
  } catch (error) {
    const message =
      error instanceof UserError ? error.message
      : error instanceof ZodError ? error.issues[0].message
      : null;
    if (message === null) throw error;
    const values = { ...input };
    delete values.password; // never send a password back to the browser
    return { error: message, values };
  }
}
