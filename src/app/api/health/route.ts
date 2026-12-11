import { NextResponse } from "next/server";
import { envProblems } from "@/server/env";
import { adminDb } from "@/server/supabase/admin";
import { demoConfigured, vapidKeysMatch } from "@/server/demo-push";

/**
 * Setup check for the owner: lists missing setting NAMES (never values) and
 * whether the database schema is installed.
 */
export async function GET() {
  const missing = envProblems();
  let database = "not checked";
  if (missing.length === 0) {
    const { error } = await adminDb().from("tenants").select("id", { head: true, count: "exact" });
    database = error ? `error: ${error.message}` : "ok";
  }
  return NextResponse.json(
    {
      ok: missing.length === 0 && database === "ok",
      demo: demoConfigured() ? (vapidKeysMatch() ? "ok" : "VAPID keys do not match each other") : "VAPID keys missing",
      missingOrInvalidSettings: missing,
      database,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
