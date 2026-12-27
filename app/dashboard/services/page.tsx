import type { Metadata } from "next";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { formatMoney } from "@/lib/format";
import { addService, updateService } from "@/server/actions/salon";
import { requireOwner } from "@/server/auth/session";
import { listServices, type Service } from "@/server/services/salon";

export const metadata: Metadata = { title: "Services" };

const Fields = ({ service }: { service?: Service }) => (
  <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
    <Field label="Name" name="name" defaultValue={service?.name} />
    <Field label="Minutes" name="durationMin" type="number" min={5} max={600} defaultValue={service?.duration_min} />
    <Field label="Price (₦)" name="priceKobo" type="number" min={0} step="0.01"
      defaultValue={service && service.price_kobo / 100} />
  </div>
);

export default async function Services() {
  const { tenant } = await requireOwner();
  const services = await listServices(tenant.id);
  return (
    <div className="max-w-3xl space-y-6">
      <h1>Services</h1>
      {services.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white">
          {services.map((s) => (
            <li key={s.id}>
              <details className="px-5">
                <summary className="flex cursor-pointer items-center justify-between gap-4 py-4">
                  <span>
                    <span className="font-medium">{s.name}</span>
                    <span className="block text-sm text-soft">{s.duration_min} min{!s.active && " · Hidden from customers"}</span>
                  </span>
                  <span className="flex items-center gap-4 tabular-nums">
                    {s.price_kobo ? formatMoney(s.price_kobo) : "Free"} <span className="link">Edit</span>
                  </span>
                </summary>
                <div className="pb-5">
                  <ActionForm action={updateService}>
                    <input type="hidden" name="id" value={s.id} />
                    <Fields service={s} />
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="active" defaultChecked={s.active} className="size-4 accent-brand" />
                      Customers can book this
                    </label>
                    <SubmitButton>Save</SubmitButton>
                  </ActionForm>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <section className="card space-y-4">
        <h2>Add a service</h2>
        <ActionForm action={addService}>
          <Fields />
          <p className="text-sm text-soft">Set the price to 0 for a free service. Customers then book without paying.</p>
          <SubmitButton>Add service</SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}
