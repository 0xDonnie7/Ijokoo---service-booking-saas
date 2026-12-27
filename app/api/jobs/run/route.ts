import { safeEqual } from "@/server/auth/tokens";
import { runJobs } from "@/server/services/jobs";

/** Sends reminders and frees unpaid slots. EventBridge calls it every 5 minutes. */
export async function POST(request: Request) {
  const secret = process.env.JOBS_SECRET;
  if (!secret || !safeEqual(request.headers.get("x-jobs-key") ?? "", secret)) {
    return new Response("Not allowed", { status: 401 });
  }
  return Response.json(await runJobs());
}
