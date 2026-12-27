import { NavLink } from "@/components/nav-link";
import { SubmitButton } from "@/components/form";
import { LogoMark } from "@/components/logo";
import { logOut, switchSalon } from "@/server/actions/accounts";
import { getMemberships, requireMember } from "@/server/auth/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const memberships = (await getMemberships()) ?? [];
  return (
    <>
      <header className="on-brand bg-brand text-white">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {memberships.length > 1 ? (
              <form action={switchSalon} className="flex items-center gap-2 text-ink">
                <label htmlFor="salon" className="sr-only">Salon</label>
                <select id="salon" name="tenantId" key={member.tenant.id} defaultValue={member.tenant.id} className="input w-auto! font-semibold">
                  {memberships.map((m) => <option key={m.id} value={m.tenant.id}>{m.tenant.name}</option>)}
                </select>
                <SubmitButton className="btn-quiet">Switch</SubmitButton>
              </form>
            ) : (
              <span className="flex items-center gap-2.5 font-display text-xl font-bold tracking-[-0.015em]">
                <LogoMark className="size-8" />{member.tenant.name}
              </span>
            )}
            <form action={logOut} className="flex items-center gap-3">
              <span className="text-pale">{member.userName}</span>
              <button className="font-semibold underline underline-offset-2">Log out</button>
            </form>
          </div>
          <nav aria-label="Dashboard" className="-mx-1 mt-2 flex gap-1 overflow-x-auto p-1">
            <NavLink href="/dashboard">Calendar</NavLink>
            {member.role === "owner" && (
              <>
                <NavLink href="/dashboard/services">Services</NavLink>
                <NavLink href="/dashboard/staff">Team</NavLink>
                <NavLink href="/dashboard/payments">Payments</NavLink>
                <NavLink href="/dashboard/settings">Settings</NavLink>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">{children}</main>
    </>
  );
}
