import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { z } from "zod";

/**
 * Demo mode: no database. The phone sends its own push subscription and we
 * notify that same phone after a short delay. Only needs the VAPID keys.
 */

/** Read at request time (a plain NEXT_PUBLIC_ lookup is frozen at build time). */
export const VAPID_PUBLIC = "NEXT_PUBLIC_VAPID_PUBLIC_KEY";

// Only real browser push services, so this cannot be used to make requests elsewhere.
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];

export const demoRequestSchema = z.object({
  number: z.string().regex(/^[A-Z0-9]{1,8}$/),
  subscription: z.object({
    endpoint: z
      .string()
      .url()
      .max(1000)
      .refine((u) => {
        const url = new URL(u);
        return url.protocol === "https:" && PUSH_HOSTS.some((h) => h.test(url.hostname));
      }, "not a push service"),
    keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
  }),
});

export function demoConfigured(): boolean {
  return Boolean(process.env[VAPID_PUBLIC] && process.env.VAPID_PRIVATE_KEY);
}

export type Sub = z.infer<typeof demoRequestSchema>["subscription"];
export const subscriptionSchema = demoRequestSchema.shape.subscription;

/** Low-level send used by both demos. Returns false if the push service refused. */
export async function pushTo(sub: Sub, payload: Record<string, unknown>): Promise<boolean> {
  try {
    await sendNotification(sub, JSON.stringify(payload), {
      TTL: 3600,
      urgency: "high",
      timeout: 10_000,
      vapidDetails: {
        subject: process.env.VAPID_SUBJECT || "https://nowtie.sookma.works",
        publicKey: process.env[VAPID_PUBLIC]!,
        privateKey: process.env.VAPID_PRIVATE_KEY!,
      },
    });
    return true;
  } catch (err) {
    const status = err instanceof WebPushError ? err.statusCode : 0;
    console.error("push failed", status, (err as Error).message);
    return false;
  }
}

export async function sendDemoPush(input: z.infer<typeof demoRequestSchema>): Promise<void> {
  const payload = {
    title: `Pesanan ${input.number} siap!`,
    body: "Kopi Senja (demo): ambil di Konter 3",
    tag: "nowtie-demo",
    url: `/demo?ready=${input.number}`,
  };
  try {
    await sendNotification(input.subscription, JSON.stringify(payload), {
      TTL: 600,
      urgency: "high",
      timeout: 10_000,
      vapidDetails: {
        subject: process.env.VAPID_SUBJECT || "https://nowtie.sookma.works",
        publicKey: process.env[VAPID_PUBLIC]!,
        privateKey: process.env.VAPID_PRIVATE_KEY!,
      },
    });
  } catch (err) {
    const status = err instanceof WebPushError ? err.statusCode : 0;
    console.error("demo push failed", status, (err as Error).message);
  }
}

/** Small per-instance limiter: plenty for a demo. */
const hits = new Map<string, { at: number; n: number }>();
export function demoRateOk(key: string): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.at > 60_000) {
    hits.set(key, { at: now, n: 1 });
    return true;
  }
  h.n++;
  return h.n <= 30;
}
