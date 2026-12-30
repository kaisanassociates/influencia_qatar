import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { CONTENT_TAG } from "@/modules/content/queries";
import { buildActiveEdition, type ActiveEdition, type EditionRow } from "./edition-model";

const COLS = "id,code,edition_number,title,subtitle,starts_at,ends_at,registration_deadline,venue_name,venue_city,capacity,registration_open,status,public_name,public_slug,public_order,public_active,is_featured,site_config";

export async function getActiveEditions(): Promise<ActiveEdition[]> {
  "use cache"; cacheTag(CONTENT_TAG); cacheLife("minutes");
  try {
    const { data, error } = await createPublicClient().from("event_editions").select(COLS)
      .eq("public_active", true).in("status", ["upcoming", "active"]).order("public_order").order("edition_number");
    if (error) throw error;
    return (data ?? []).map((row) => buildActiveEdition(row as EditionRow));
  } catch {
    return [];
  }
}

export async function getEditionBySlug(slug: string): Promise<ActiveEdition | null> {
  "use cache"; cacheTag(CONTENT_TAG); cacheLife("minutes");
  try {
    const { data, error } = await createPublicClient().from("event_editions").select(COLS)
      .eq("public_slug", slug).eq("public_active", true).in("status", ["upcoming", "active"]).maybeSingle();
    if (error) throw error;
    return data ? buildActiveEdition(data as EditionRow) : null;
  } catch {
    return null;
  }
}

export async function getEditionByCode(code: string): Promise<ActiveEdition | null> {
  "use cache"; cacheTag(CONTENT_TAG); cacheLife("minutes");
  try {
    const { data, error } = await createPublicClient().from("event_editions").select(COLS)
      .eq("code", code).eq("public_active", true).in("status", ["upcoming", "active"]).maybeSingle();
    if (error) throw error;
    return data ? buildActiveEdition(data as EditionRow) : null;
  } catch {
    return null;
  }
}

/**
 * The default active edition, otherwise the earliest ordered active edition.
 * Read with the anonymous client (RLS + the 0017 column grant are the guard). Falls back to built-in constants if the DB is unreachable.
 */
export async function getActiveEdition(): Promise<ActiveEdition> {
  "use cache"; cacheTag(CONTENT_TAG); cacheLife("minutes");
  try {
    const db = createPublicClient();
    const featured = await db.from("event_editions").select(COLS).eq("is_featured", true).eq("public_active", true)
      .in("status", ["upcoming", "active"]).maybeSingle();
    if (featured.data) return buildActiveEdition(featured.data as EditionRow);
    const next = await db.from("event_editions").select(COLS).eq("public_active", true).in("status", ["upcoming", "active"])
      .order("public_order").order("edition_number").limit(1).maybeSingle();
    return buildActiveEdition((next.data as EditionRow | null) ?? null);
  } catch {
    return buildActiveEdition(null);
  }
}
