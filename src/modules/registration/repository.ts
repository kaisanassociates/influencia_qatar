import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Availability, RegistrationRepository, StatusRecord } from "./service";

/** Supabase-backed repository. Service-role client: only reachable through vetted server actions. */
export const supabaseRegistrationRepository: RegistrationRepository = {
  async getAvailability(code): Promise<Availability | null> {
    const db = createAdminClient();
    const { data: ed, error } = await db.from("event_editions")
      .select("id, starts_at, ends_at, capacity, waitlist_enabled, registration_open, registration_deadline").eq("code", code).maybeSingle();
    if (error) throw error;
    if (!ed) return null;
    const [{ count: confirmed, error: confirmedError }, { count: held, error: heldError }, { data: pages, error: pagesError }] = await Promise.all([
      db.from("registrations").select("id", { count: "exact", head: true }).eq("edition_id", ed.id).eq("status", "confirmed"),
      db.from("registrations").select("id", { count: "exact", head: true }).eq("edition_id", ed.id).eq("seat_held", true).neq("status", "confirmed"),
      db.from("content_pages").select("slug,body,status").in("slug", ["privacy", "terms"]),
    ]);
    if (confirmedError) throw confirmedError;
    if (heldError) throw heldError;
    if (pagesError) throw pagesError;
    const ready = new Set((pages ?? []).filter((page) => page.status === "published" && page.body.trim().length > 200).map((page) => page.slug));
    return {
      registrationOpen: ed.registration_open, startsAt: ed.starts_at, endsAt: ed.ends_at, confirmed: confirmed ?? 0, held: held ?? 0,
      capacity: ed.capacity, waitlistEnabled: ed.waitlist_enabled, deadline: ed.registration_deadline,
      legalReady: ready.has("privacy") && ready.has("terms"),
    };
  },

  async register(code, data) {
    const db = createAdminClient();
    const { data: rows, error } = await db.rpc("register_for_edition", { p_edition_code: code, p_data: data });
    if (error) {
      console.error("Registration RPC failed", { operation: "register_for_edition", code: error.code });
      throw new Error(error.message);
    }
    const row = Array.isArray(rows) ? rows[0] : rows;
    return { registrationId: row.registration_id, reference: row.reference };
  },

  async findForStatus(reference): Promise<StatusRecord | null> {
    const db = createAdminClient();
    const { data, error } = await db.from("registrations")
      .select("id,edition_id,reference,status,participants(full_name,email,mobile,whatsapp),event_editions(title,whatsapp_group_url,starts_at,venue_name,venue_city),payments(status,created_at)")
      .eq("reference", reference).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const { data: redemption, error: redemptionError } = await db.from("referral_redemptions")
      .select("discount_amount,referral_codes(code)").eq("registration_id", data.id).maybeSingle();
    if (redemptionError) throw redemptionError;
    const p = data.participants as unknown as { full_name: string; email: string | null; mobile: string | null; whatsapp: string | null };
    const e = data.event_editions as unknown as { title: string; whatsapp_group_url: string | null; starts_at: string | null; venue_name: string | null; venue_city: string | null };
    const pays = ((data.payments ?? []) as { status: string; created_at: string }[]).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const referral = redemption as unknown as { discount_amount: number | string; referral_codes: { code: string } | null } | null;
    return { registrationId: data.id, editionId: data.edition_id, reference: data.reference, status: data.status, fullName: p.full_name, email: p.email, mobile: p.mobile, whatsapp: p.whatsapp,
      editionTitle: e.title, whatsappGroupUrl: e.whatsapp_group_url, paymentStatus: pays[0]?.status ?? null,
      startsAt: e.starts_at, venueName: e.venue_name, venueCity: e.venue_city,
      referralDiscount: referral ? { label: `Referral ${referral.referral_codes?.code ?? ""}`.trim(), type: "fixed", value: Number(referral.discount_amount) } : null };
  },
};
