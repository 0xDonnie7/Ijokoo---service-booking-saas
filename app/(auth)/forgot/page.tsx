import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { requestReset } from "@/server/actions/accounts";

export const metadata: Metadata = { title: "Reset your password" };

export default function Forgot() {
  return (
    <>
      <h1>Reset your password</h1>
      <ActionForm action={requestReset}>
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <SubmitButton>Email me a link</SubmitButton>
      </ActionForm>
      <Link className="link" href="/login">Back to log in</Link>
    </>
  );
}
