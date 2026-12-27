import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { logIn } from "@/server/actions/accounts";

export const metadata: Metadata = { title: "Log in" };

export default async function LogIn({ searchParams }: PageProps<"/login">) {
  const { reset } = await searchParams;
  return (
    <>
      <h1>Welcome back</h1>
      {reset && <p role="status" className="rounded-lg bg-leaf-tint px-3 py-2 text-leaf">Password changed. Log in with the new one.</p>}
      <ActionForm action={logIn}>
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <SubmitButton>Log in</SubmitButton>
      </ActionForm>
      <p className="flex flex-wrap justify-between gap-2">
        <Link className="link" href="/forgot">Forgot your password?</Link>
        <Link className="link" href="/signup">Set up a salon</Link>
      </p>
    </>
  );
}
