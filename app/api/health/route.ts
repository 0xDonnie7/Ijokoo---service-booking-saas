import { withoutTenant } from "@/server/db";

export const dynamic = "force-dynamic";

/** The load balancer calls this to check that the app and database are working. */
export async function GET() {
  try {
    await withoutTenant((db) => db.query("select 1"));
    return Response.json({ ok: true });
  } catch (error) {
    console.error("HEALTH_CHECK_FAILED", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
