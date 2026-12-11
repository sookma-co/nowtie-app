import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { processDueJobs, runCleanup } from "@/server/push";

export const maxDuration = 60;

function authorized(req: Request): boolean {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${env().CRON_SECRET}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Called every minute by Supabase cron (see supabase/cron.sql). */
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const push = await processDueJobs();
  if (new URL(req.url).searchParams.get("cleanup") === "1") await runCleanup();
  return NextResponse.json(push);
}
