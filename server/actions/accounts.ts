"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/form";
import { clientIp, limit } from "@/server/auth/rate-limit";
import { chooseSalon, endSession, getMemberships, startSession } from "@/server/auth/session";
import * as accounts from "@/server/services/accounts";
import * as inputs from "./inputs";
import { run } from "./run";

export async function signUp(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await limit(`signup:${await clientIp()}`, 10, 60);
    const { userId, tenantId } = await accounts.signUp(inputs.signUp.parse(input));
    await startSession(userId);
    await chooseSalon(tenantId);
    redirect("/dashboard/services");
  });
}

export async function logIn(_: FormState, form: FormData) {
  return run(form, async (input) => {
    const email = inputs.email.parse(input.email);
    await limit(`login-ip:${await clientIp()}`, 50, 15);
    await limit(`login:${email}`, 10, 15);
    await startSession(await accounts.logIn(email, input.password ?? ""));
    redirect("/dashboard");
  });
}

export async function logOut() {
  await endSession();
  redirect("/login");
}

export async function requestReset(_: FormState, form: FormData) {
  return run(form, async (input) => {
    const email = inputs.email.parse(input.email);
    await limit(`reset-ip:${await clientIp()}`, 20, 60);
    await limit(`reset:${email}`, 3, 60);
    await accounts.requestPasswordReset(email);
    // The same answer either way, so this form doesn't reveal who has an account.
    return "If that email has an account, a reset link is on its way.";
  });
}

export async function resetPassword(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await accounts.resetPassword(input.token ?? "", inputs.newPassword.parse(input.password));
    redirect("/login?reset=1");
  });
}

export async function acceptInvite(_: FormState, form: FormData) {
  return run(form, async (input) => {
    await limit(`invite:${await clientIp()}`, 20, 15);
    const invite = await accounts.findInvite(input.token ?? "");
    const password = invite?.hasAccount
      ? (input.password ?? "") : inputs.newPassword.parse(input.password);
    const { userId, tenantId } = await accounts.acceptInvite(
      input.token ?? "", (input.name ?? "").trim().slice(0, 120), password);
    await startSession(userId);
    await chooseSalon(tenantId);
    redirect("/dashboard");
  });
}

export async function switchSalon(form: FormData) {
  const tenantId = String(form.get("tenantId"));
  const memberships = await getMemberships();
  if (memberships?.some((m) => m.tenant.id === tenantId)) await chooseSalon(tenantId);
  redirect("/dashboard");
}
