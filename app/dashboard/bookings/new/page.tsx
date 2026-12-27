import type { Metadata } from "next";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { SlotPicker } from "@/components/slot-picker";
import { bookForCustomer } from "@/server/actions/bookings";
import { requireMember } from "@/server/auth/session";

export const metadata: Metadata = { title: "New booking" };

export default async function NewBooking({ searchParams }: PageProps<"/dashboard/bookings/new">) {
  const member = await requireMember();
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1>New booking</h1>
        <p className="text-soft">For phone and walk-in customers. The customer pays at the salon.</p>
      </div>
      <SlotPicker tenant={member.tenant} base="/dashboard/bookings/new" query={await searchParams}
        isPublic={false} onlyStaffId={member.role === "owner" ? undefined : member.id}>
        {(choice) => (
          <section className="card space-y-4">
            <h2>Customer</h2>
            <ActionForm action={bookForCustomer}>
              <input type="hidden" name="serviceId" value={choice.serviceId} />
              <input type="hidden" name="staffId" value={choice.staffId} />
              <input type="hidden" name="startsAt" value={choice.startsAt} />
              <Field label="Name" name="name" autoComplete="off" />
              <Field label="Email" name="email" type="email" autoComplete="off" hint="We send the confirmation here." />
              <Field label="Phone (optional)" name="phone" type="tel" required={false} autoComplete="off" />
              <SubmitButton>Add booking</SubmitButton>
            </ActionForm>
          </section>
        )}
      </SlotPicker>
    </div>
  );
}
