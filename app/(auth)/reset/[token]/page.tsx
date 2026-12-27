import type { Metadata } from "next";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { resetPassword } from "@/server/actions/accounts";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function Reset({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params;
  return (
    <>
      <h1>Choose a new password</h1>
      <ActionForm action={resetPassword}>
        <input type="hidden" name="token" value={token} />
        <Field label="New password" name="password" type="password" autoComplete="new-password"
          minLength={10} hint="At least 10 characters." />
        <SubmitButton>Save password</SubmitButton>
      </ActionForm>
    </>
  );
}
