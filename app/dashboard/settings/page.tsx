import type { Metadata } from "next";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/form";
import { timezoneOptions } from "@/lib/timezones";
import { updateSettings } from "@/server/actions/salon";
import { requireOwner } from "@/server/auth/session";
import { appUrl } from "@/server/config";
import { getSubaccount } from "@/server/services/salon";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const { tenant } = await requireOwner();
  const url = `${appUrl()}/book/${tenant.slug}`;
  return (
    <div className="max-w-xl space-y-6">
      <h1>Settings</h1>
      <section className="card space-y-2">
        <h2>Your booking page</h2>
        <p className="text-soft">Share this link with your customers.</p>
        <a className="link break-all" href={url}>{url}</a>
      </section>
      <section className="card">
        <ActionForm action={updateSettings}>
          <Field label="Salon name" name="name" defaultValue={tenant.name} />
          <SelectField label="Time zone" name="timezone" defaultValue={tenant.timezone} options={timezoneOptions()} />
          <Field label="Paystack subaccount (optional)" name="subaccount" required={false}
            defaultValue={(await getSubaccount(tenant.id)) ?? ""} placeholder="ACCT_..."
            hint="Sends this salon's payments to its own bank account. Without it, money goes to the main Paystack account." />
          <SubmitButton>Save settings</SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}
