import "server-only";
import { sendNotification, setVapidDetails, WebPushError } from "web-push";
import { adminDb } from "@/server/supabase/admin";
import { env } from "@/server/env";
import { buildPushPayload } from "@/lib/push-payload";

/**
 * The push queue lives in Postgres (push_jobs). Any number of workers can run
 * this at once: claim_push_jobs uses SKIP LOCKED so a job is sent only once.
 * It runs right after a staff action (via `after`) and every minute from a
 * Supabase cron job as a safety net.
 */

const MAX_ATTEMPTS = 5;
let configured = false;

function configure() {
  if (configured) return;
  const e = env();
  setVapidDetails(e.VAPID_SUBJECT, e.NEXT_PUBLIC_VAPID_PUBLIC_KEY, e.VAPID_PRIVATE_KEY);
  configured = true;
}

type Job = { id: number; order_id: string; kind: "ready" | "reminder"; attempts: number };

type OrderForPush = {
  id: string;
  number: string;
  status: string;
  tenants: { name: string; counter_label: string };
  tickets: { id: string; push_endpoint: string | null; push_p256dh: string | null; push_auth: string | null }[];
};

export async function processDueJobs(limit = 50): Promise<{ sent: number; failed: number; jobs: number }> {
  configure();
  const db = adminDb();
  const { data: jobs, error } = await db.rpc("claim_push_jobs", { p_limit: limit });
  if (error) throw new Error(`claim failed: ${error.message}`);

  let sent = 0;
  let failed = 0;
  for (const job of (jobs ?? []) as Job[]) {
    const r = await runJob(job);
    sent += r.sent;
    failed += r.failed;
  }
  return { sent, failed, jobs: jobs?.length ?? 0 };
}

async function runJob(job: Job): Promise<{ sent: number; failed: number }> {
  const db = adminDb();
  const { data: order } = await db
    .from("orders")
    .select("id, number, status, tenants!inner(name, counter_label), tickets(id, push_endpoint, push_p256dh, push_auth)")
    .eq("id", job.order_id)
    .maybeSingle<OrderForPush>();

  // Order undone or closed meanwhile: nothing to say any more.
  if (!order || order.status !== "ready") {
    await db.from("push_jobs").update({ state: "cancelled" }).eq("id", job.id);
    return { sent: 0, failed: 0 };
  }

  let sent = 0;
  let transient = 0;
  const targets = order.tickets.filter((t) => t.push_endpoint && t.push_p256dh && t.push_auth);

  await Promise.all(
    targets.map(async (t) => {
      const payload = buildPushPayload({
        kind: job.kind,
        tenantName: order.tenants.name,
        counterLabel: order.tenants.counter_label,
        number: order.number,
        ticketId: t.id,
        orderId: order.id,
      });
      try {
        await sendNotification(
          { endpoint: t.push_endpoint!, keys: { p256dh: t.push_p256dh!, auth: t.push_auth! } },
          JSON.stringify(payload),
          { TTL: 60 * 60, urgency: "high", timeout: 10_000 },
        );
        sent++;
      } catch (err) {
        const status = err instanceof WebPushError ? err.statusCode : 0;
        if (status === 404 || status === 410) {
          // Subscription is gone (permission revoked, browser data cleared): forget it.
          await db
            .from("tickets")
            .update({ push_endpoint: null, push_p256dh: null, push_auth: null })
            .eq("id", t.id);
        } else {
          transient++;
          console.error("push send failed", status, (err as Error).message);
        }
      }
    }),
  );

  if (transient > 0 && sent === 0 && job.attempts < MAX_ATTEMPTS) {
    const backoffSeconds = 5 * 2 ** job.attempts;
    await db
      .from("push_jobs")
      .update({
        state: "pending",
        run_at: new Date(Date.now() + backoffSeconds * 1000).toISOString(),
        last_error: `${transient} transient failure(s)`,
      })
      .eq("id", job.id);
  } else {
    await db
      .from("push_jobs")
      .update({ state: transient > 0 && sent === 0 ? "failed" : "done", last_error: transient ? `${transient} failed` : null })
      .eq("id", job.id);
  }
  return { sent, failed: transient };
}

export async function runCleanup(): Promise<void> {
  const { error } = await adminDb().rpc("cleanup_expired");
  if (error) throw new Error(`cleanup failed: ${error.message}`);
}
