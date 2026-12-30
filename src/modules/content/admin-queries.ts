import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseRegistrationFormConfig } from "@/modules/registration/form-config";

const db = () => createAdminClient();
const ok = <T,>(r: { data: T | null; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as T; };

export const adminSections = async (editionId?: string) => {
  let q = db().from("homepage_sections").select("*").order("sort_order");
  q = editionId ? q.eq("edition_id", editionId) : q.is("edition_id", null);
  return ok(await q);
};
export const adminVideos = async (editionId?: string) => {
  let q = db().from("media_videos").select("*,media_categories(name)").order("created_at", { ascending: false });
  q = editionId ? q.eq("edition_id", editionId) : q.is("edition_id", null);
  return ok(await q);
};
export const adminTestimonials = async (editionId?: string) => {
  let q = db().from("testimonials").select("*,event_editions(code)").order("created_at", { ascending: false });
  q = editionId ? q.eq("edition_id", editionId) : q.is("edition_id", null);
  return ok(await q);
};
export const adminGallery = async (editionId: string) => ok(await db().from("media_gallery").select("*").eq("edition_id", editionId).order("sort_order").order("created_at", { ascending: false }));
export const adminArticles = async () => ok(await db().from("blog_articles").select("*,media_categories(name)").order("updated_at", { ascending: false }));
export const adminPages = async () => ok(await db().from("content_pages").select("*").order("slug"));
export const adminSocial = async () => ok(await db().from("social_links").select("*"));
export const adminNav = async () => { const r = await db().from("site_settings").select("value").eq("key", "nav").maybeSingle(); return (r.data?.value as { items?: { label: string; href: string; visible: boolean }[] } | undefined)?.items ?? null; };
export const adminEditions = async () => ok(await db().from("event_editions").select("id,code,edition_number,title,status,is_featured,starts_at,capacity,registration_open,public_name,public_slug,public_order,public_active").order("edition_number", { ascending: false }));
export const adminBranding = async () => { const r = await db().from("site_settings").select("value").eq("key", "branding").maybeSingle(); return (r.data?.value ?? {}) as import("./queries").Branding; };
export const adminEditionSiteConfig = async (editionId: string) => {
  const { data, error } = await db().from("event_editions").select("id,code,title,site_config").eq("id", editionId).single();
  if (error) throw error;
  const { data: draft, error: draftError } = await db().from("event_edition_site_drafts").select("config").eq("edition_id", editionId).maybeSingle();
  if (draftError) throw draftError;
  return { edition: data, draft: draft?.config ?? null };
};

export const adminRegistrationForm = async () => {
  const { data, error } = await db().from("site_settings").select("value").eq("key", "registration_form").maybeSingle();
  if (error) throw new Error(error.message);
  return parseRegistrationFormConfig(data?.value);
};

export async function adminRegistrationCategories(editionId: string): Promise<string[]> {
  const { data, error } = await db().from("registrations").select("category").eq("edition_id", editionId).not("category", "is", null).limit(10000);
  if (error) throw new Error(error.message);
  return [...new Set((data ?? []).map((row) => row.category).filter((category): category is string => typeof category === "string"))];
}
