import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/form";
import { timezoneOptions } from "@/lib/timezones";
import { signUp } from "@/server/actions/accounts";

export const metadata: Metadata = { title: "Set up your salon" };

export default function SignUp() {
  return (
    <>
      <h1>Set up your salon</h1>
      <ActionForm action={signUp}>
        <Field label="Salon name" name="salonName" autoComplete="organization" />
        <SelectField label="Time zone" name="timezone" defaultValue="Africa/Lagos" options={timezoneOptions()} />
        <Field label="Your name" name="name" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="new-password"
          minLength={10} hint="At least 10 characters." />
        <SubmitButton>Create salon</SubmitButton>
      </ActionForm>
      <p>Already have an account? <Link className="link" href="/login">Log in</Link></p>
    </>
  );
}
