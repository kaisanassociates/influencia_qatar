import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured } from "@/modules/notifications/email";

/** Liveness + database reachability for post-deploy checks and uptime monitors. Reveals nothing but ok/degraded. */
export async function GET() {
  let db = false, methods = false;
  try {
    const c = createAdminClient();
    const { error } = await c.from("events").select("id", { head: true, count: "exact" }).limit(1); db = !error;
    if (db) { const { count } = await c.from("payment_settings").select("id", { head: true, count: "exact" }).eq("enabled", true); methods = (count ?? 0) > 0; }
  } catch { db = false; }
  // Booleans only: no values, names or counts of anything sensitive.
  return NextResponse.json({ status: db ? "ok" : "degraded", db: db ? "ok" : "unreachable", email: emailConfigured(), payment_methods: methods }, { status: db ? 200 : 503, // Edge-cached for 30 s so repeated calls (monitors, scrapers) cannot drive database traffic.
    headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=30" } });
}
