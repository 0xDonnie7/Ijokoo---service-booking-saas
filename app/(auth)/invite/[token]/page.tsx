import type { Metadata } from "next";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { acceptInvite } from "@/server/actions/accounts";
import { findInvite } from "@/server/services/accounts";

export const metadata: Metadata = { title: "Join a salon", referrer: "no-referrer" };

export default async function Invite({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const invite = await findInvite(token);
  if (!invite) {
    return (
      <>
        <h1>This invite has expired</h1>
        <p className="text-soft">Ask the salon owner to send you a new one.</p>
      </>
    );
  }
  return (
    <>
      <h1>Join {invite.salon}</h1>
      <p className="text-soft">You&apos;re joining as {invite.role} with {invite.email}.</p>
      <ActionForm action={acceptInvite}>
        <input type="hidden" name="token" value={token} />
        {invite.hasAccount ? (
          <Field label="Your current password" name="password" type="password" autoComplete="current-password"
            hint="You already have an account with this email." />
        ) : (
          <>
            <Field label="Your name" name="name" autoComplete="name" />
            <Field label="Choose a password" name="password" type="password" autoComplete="new-password"
              minLength={10} hint="At least 10 characters." />
          </>
        )}
        <SubmitButton>Join {invite.salon}</SubmitButton>
      </ActionForm>
    </>
  );
}
