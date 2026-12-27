import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { SlotPicker } from "@/components/slot-picker";
import { formatDateTime, formatMoney } from "@/lib/format";
import { bookPublic } from "@/server/actions/bookings";
import { HOLD_MINUTES } from "@/server/services/bookings";
import { findTenant } from "@/server/services/salon";

export async function generateMetadata({ params }: PageProps<"/book/[slug]">): Promise<Metadata> {
  const tenant = await findTenant((await params).slug);
  return { title: tenant ? `Book at ${tenant.name}` : "Not found" };
}

export default async function BookPage({ params, searchParams }: PageProps<"/book/[slug]">) {
  const tenant = await findTenant((await params).slug);
  if (!tenant) notFound();
  return (
    <>
      <header className="rounded-b-3xl bg-brand text-white">
        <div className="mx-auto max-w-2xl px-5 pb-7 pt-8 sm:px-6 sm:pt-12">
          <p className="text-pale">Book online</p>
          <h1>{tenant.name}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-8 sm:px-6">
      <SlotPicker tenant={tenant} base={`/book/${tenant.slug}`} query={await searchParams} isPublic>
        {(choice) => (
          <section className="card space-y-4">
            <div>
              <h2>Your details</h2>
              <p className="text-soft">
                {choice.service} with {choice.staff}, {formatDateTime(new Date(choice.startsAt), tenant.timezone)}
              </p>
            </div>
            <ActionForm action={bookPublic}>
              <input type="hidden" name="slug" value={tenant.slug} />
              <input type="hidden" name="serviceId" value={choice.serviceId} />
              <input type="hidden" name="staffId" value={choice.staffId} />
              <input type="hidden" name="startsAt" value={choice.startsAt} />
              <Field label="Name" name="name" autoComplete="name" />
              <Field label="Email" name="email" type="email" autoComplete="email" />
              <Field label="Phone (optional)" name="phone" type="tel" autoComplete="tel" required={false} />
              <SubmitButton className="btn w-full">
                {choice.priceKobo ? `Pay ${formatMoney(choice.priceKobo)}` : "Book now"}
              </SubmitButton>
              {choice.priceKobo > 0 && (
                <p className="text-center text-sm text-soft">We hold your time for {HOLD_MINUTES} minutes while you pay.</p>
              )}
            </ActionForm>
          </section>
        )}
      </SlotPicker>
      </main>
    </>
  );
}
