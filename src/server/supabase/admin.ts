import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/server/env";

let client: SupabaseClient | null = null;

/**
 * Service-role client. Bypasses row-level security, so it is used only by the
 * server code paths for anonymous customers and the push worker, each of which
 * checks access itself (ticket token, poster code or cron secret).
 */
export function adminDb(): SupabaseClient {
  if (!client) {
    const e = env();
    client = createClient(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
