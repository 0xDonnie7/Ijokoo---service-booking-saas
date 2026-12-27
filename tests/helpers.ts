import { randomUUID } from "node:crypto";
import pg from "pg";
import { addDays, localDate } from "@/lib/format";
import { listMemberships } from "@/server/auth/member";
import { signUp } from "@/server/services/accounts";
import { listSlots } from "@/server/services/bookings";
import { addService, listServices } from "@/server/services/salon";

export async function makeSalon(priceKobo = 500_000) {
  const { userId } = await signUp({
    name: "Ada Owner",
    email: `${randomUUID()}@example.com`,
    password: "correct horse",
    salonName: "Test Salon",
    timezone: "Africa/Lagos",
  });
  const [owner] = await listMemberships(userId);
  await addService(owner, { name: "Haircut", durationMin: 45, priceKobo });
  const [service] = await listServices(owner.tenant.id);
  return { owner, tenant: owner.tenant, service };
}

/** The next Monday that is at least two days away. */
export function nextMonday() {
  let date = addDays(localDate(new Date(), "Africa/Lagos"), 2);
  while (new Date(`${date}T00:00:00Z`).getUTCDay() !== 1) date = addDays(date, 1);
  return date;
}

export type Salon = Awaited<ReturnType<typeof makeSalon>>;

export const slotsFor = (salon: Salon, date = nextMonday(), isPublic = true) =>
  listSlots(salon.tenant, {
    staffId: salon.owner.id, durationMin: salon.service.duration_min, date, isPublic,
  });

export const bookingFor = (salon: Salon, startsAt: Date) => ({
  serviceId: salon.service.id,
  staffId: salon.owner.id,
  startsAt,
  customer: { name: "Bola", email: "bola@example.com", phone: "0800" },
});

/** Skips tenant separation. For arranging and checking test data only. */
export async function asDatabaseOwner(sql: string, values: unknown[] = []) {
  const client = new pg.Client(process.env.DATABASE_ADMIN_URL);
  await client.connect();
  try {
    return (await client.query(sql, values)).rows;
  } finally {
    await client.end();
  }
}
