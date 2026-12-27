"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/form";
import { requireMember } from "@/server/auth/session";
import { inviteMember } from "@/server/services/accounts";
import { markRefunded } from "@/server/services/payments";
import * as salon from "@/server/services/salon";
import * as inputs from "./inputs";
import { run } from "./run";

// Each service function checks for the owner role itself.

export async function addService(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await salon.addService(await requireMember(), inputs.service.parse(input));
    revalidatePath("/dashboard/services");
    return "Service added.";
  });
}

export async function updateService(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await salon.updateService(await requireMember(), inputs.id.parse(input.id), {
      ...inputs.service.parse(input), active: input.active === "on",
    });
    revalidatePath("/dashboard/services");
    return "Saved.";
  });
}

export async function invite(_: FormState, form: FormData) {
  return run(form, async (input) => {
    const email = inputs.email.parse(input.email);
    await inviteMember(await requireMember(), email, inputs.role.parse(input.role));
    revalidatePath("/dashboard/staff");
    return `Invite sent to ${email}.`;
  });
}

export async function setHours(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await salon.setHours(await requireMember(), inputs.id.parse(input.id), inputs.readHours(input));
    revalidatePath("/dashboard/staff");
    return "Hours saved.";
  });
}

export async function removeStaff(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await salon.removeStaff(await requireMember(), inputs.id.parse(input.id));
    revalidatePath("/dashboard/staff");
  });
}

export async function updateSettings(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await salon.updateSettings(await requireMember(), inputs.settings.parse(input));
    revalidatePath("/dashboard", "layout");
    return "Settings saved.";
  });
}

export async function refunded(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await markRefunded(await requireMember(), inputs.id.parse(input.id));
    revalidatePath("/dashboard/payments");
  });
}
