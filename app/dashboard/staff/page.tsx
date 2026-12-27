import type { Metadata } from "next";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/form";
import { Initial } from "@/components/initial";
import { WEEKDAYS } from "@/lib/format";
import { invite, removeStaff, setHours } from "@/server/actions/salon";
import { requireOwner } from "@/server/auth/session";
import { listInvites, listStaff } from "@/server/services/salon";

export const metadata: Metadata = { title: "Team" };
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export default async function Team() {
  const member = await requireOwner();
  const [staff, invites] = await Promise.all([listStaff(member.tenant.id), listInvites(member)]);
  return (
    <div className="max-w-3xl space-y-6">
      <h1>Team</h1>
      <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-white">
        {staff.map((person) => (
          <li key={person.id}>
            <details className="px-5">
              <summary className="flex cursor-pointer items-center justify-between gap-4 py-4">
                <span className="flex min-w-0 items-center gap-3">
                  <Initial name={person.name} />
                  <span className="min-w-0">
                  <span className="font-semibold">{person.name}</span>
                  <span className="block truncate text-sm text-soft">{person.role === "owner" ? "Owner" : "Staff"} · {person.email}</span>
                  </span>
                </span>
                <span className="link shrink-0">Working hours</span>
              </summary>
              <div className="space-y-4 pb-5">
                <ActionForm action={setHours} className="space-y-2">
                  <input type="hidden" name="id" value={person.id} />
                  {WEEK.map((day) => {
                    const h = person.hours.find((x) => x.weekday === day);
                    return (
                      <div key={day} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 sm:max-w-md">
                        <label className="flex items-center gap-2">
                          <input type="checkbox" name={`open-${day}`} defaultChecked={!!h} className="size-4 accent-brand" />
                          {WEEKDAYS[day]}
                        </label>
                        <input type="time" name={`opens-${day}`} defaultValue={h?.opens ?? "09:00"} className="input w-auto! px-2!" aria-label={`${WEEKDAYS[day]} start`} />
                        <span className="text-soft">to</span>
                        <input type="time" name={`closes-${day}`} defaultValue={h?.closes ?? "18:00"} className="input w-auto! px-2!" aria-label={`${WEEKDAYS[day]} finish`} />
                      </div>
                    );
                  })}
                  <SubmitButton>Save hours</SubmitButton>
                </ActionForm>
                {person.id !== member.id && (
                  <ActionForm action={removeStaff}>
                    <input type="hidden" name="id" value={person.id} />
                    <SubmitButton className="btn-danger" confirm={`Remove ${person.name} from the team?`}>Remove from team</SubmitButton>
                  </ActionForm>
                )}
              </div>
            </details>
          </li>
        ))}
        {invites.map((i) => (
          <li key={i.id} className="flex justify-between gap-4 px-5 py-4 text-soft">
            <span className="min-w-0 truncate">{i.email}</span><span className="shrink-0">Invite sent</span>
          </li>
        ))}
      </ul>
      <section className="card space-y-4">
        <h2>Invite someone</h2>
        <ActionForm action={invite}>
          <Field label="Email" name="email" type="email" autoComplete="off" />
          <SelectField label="Role" name="role" defaultValue="staff" options={[
            { value: "staff", label: "Staff: sees and changes only their own bookings" },
            { value: "owner", label: "Owner: can do everything" },
          ]} />
          <SubmitButton>Send invite</SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}
