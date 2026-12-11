import "server-only";
import { headers } from "next/headers";
import { adminDb } from "@/server/supabase/admin";
import { ipKey } from "@/server/tokens";

export async function clientIpKey(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return ipKey(ip);
}

/** True if allowed. Fails closed if the database is unreachable. */
export async function hit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await adminDb().rpc("rate_limit_hit", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit check failed", error.message);
    return false;
  }
  return data === true;
}
