import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePaymentRepository } from "@/modules/payments/repository";
import { computeFee, formatMoney } from "@/modules/payments/fees";
import { CONTENT_TAG } from "@/modules/content/queries";
import { seatsInfo, type SeatsInfo } from "./seats";

export interface PublicInfo { fee: { amount: number; label: string; discountLabel: string | null } | null; seats: SeatsInfo | null }
const NONE: PublicInfo = { fee: null, seats: null };

/**
 * Public-safe facts computed on the server with the service role: the lowest current fee and (only if the admin enabled it) seats left.
 * Nothing but these derived values ever leaves this function: no participant rows, no payment details.
 */
export async function getPublicInfo(editionCode: string): Promise<PublicInfo> {
  "use cache"; cacheTag(CONTENT_TAG); cacheLife("minutes");
  try {
    const db = createAdminClient();
    const { data: ed } = await db.from("event_editions").select("id,capacity").eq("code", editionCode).maybeSingle();
    if (!ed) return NONE;

    let fee: PublicInfo["fee"] = null;
    const methods = await supabasePaymentRepository.listMethods(ed.id);
    const priced = methods.map((m) => ({ m, f: computeFee(m.feeAmount, m.discounts, m.currency) })).filter((x) => x.f.final > 0);
    if (priced.length) {
      const best = priced.reduce((a, b) => (b.f.final < a.f.final ? b : a));
      fee = { amount: best.f.final, label: formatMoney(best.f.final, best.f.currency), discountLabel: best.f.discountApplied?.label ?? null };
    }

    let seats: SeatsInfo | null = null;
    const { data: disp } = await db.from("site_settings").select("value").eq("key", "display").maybeSingle();
    if ((disp?.value as { show_seats_remaining?: boolean } | undefined)?.show_seats_remaining === true) {
      const { count } = await db.from("registrations").select("id", { count: "exact", head: true }).eq("edition_id", ed.id).eq("status", "confirmed");
      seats = seatsInfo(ed.capacity, count ?? 0);
    }
    return { fee, seats };
  } catch {
    return NONE;
  }
}
