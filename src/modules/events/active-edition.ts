import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { CONTENT_TAG } from "@/modules/content/queries";
import { buildActiveEdition, type ActiveEdition, type EditionRow } from "./edition-model";

const COLS = "code,edition_number,title,subtitle,starts_at,ends_at,registration_deadline,venue_name,venue_city,capacity,registration_open";

/**
 * The edition the public site is about: the one marked "featured", otherwise the newest upcoming/active one.
 * Read with the anonymous client (RLS + the 0017 column grant are the guard). Falls back to built-in constants if the DB is unreachable.
 */
export async function getActiveEdition(): Promise<ActiveEdition> {
  "use cache"; cacheTag(CONTENT_TAG); cacheLife("minutes");
  try {
    const db = createPublicClient();
    const featured = await db.from("event_editions").select(COLS).eq("is_featured", true).maybeSingle();
    if (featured.data) return buildActiveEdition(featured.data as EditionRow);
    const next = await db.from("event_editions").select(COLS).in("status", ["upcoming", "active"]).order("edition_number", { ascending: false }).limit(1).maybeSingle();
    return buildActiveEdition((next.data as EditionRow | null) ?? null);
  } catch {
    return buildActiveEdition(null);
  }
}
