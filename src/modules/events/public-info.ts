import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePaymentRepository } from "@/modules/payments/repository";
import { computeFee, formatMoney } from "@/modules/payments/fees";
import { CONTENT_TAG } from "@/modules/content/queries";
import { seatsInfo, type SeatsInfo } from "./seats";
import { getEditionByCode } from "./active-edition";

export interface PublicInfo { fee: { amount: number; label: string; discountLabel: string | null } | null; seats: SeatsInfo | null }
const NONE: PublicInfo = { fee: null, seats: null };

/**
 * Public-safe facts computed on the server with the service role: the lowest current fee and (only if the admin enabled it) seats left.
 * Nothing but these derived values ever leaves this function: no participant rows, no payment details.
 */
export async function getPublicInfo(editionCode: string): Promise<PublicInfo> {
  "use cache"; cacheTag(CONTENT_TAG); cacheLife("minutes");
  try {
    const edition = await getEditionByCode(editionCode);
    if (!edition?.id) return NONE;

    let fee: PublicInfo["fee"] = null;
    const methods = await supabasePaymentRepository.listMethods(edition.id);
    const priced = methods.map((m) => ({ m, f: computeFee(m.feeAmount, m.discounts, m.currency) })).filter((x) => x.f.final > 0);
    if (priced.length) {
      const best = priced.reduce((a, b) => (b.f.final < a.f.final ? b : a));
      fee = { amount: best.f.final, label: formatMoney(best.f.final, best.f.currency), discountLabel: best.f.discountApplied?.label ?? null };
    }

    let seats: SeatsInfo | null = null;
    if ((edition.siteConfig.display as { show_seats_remaining?: boolean } | undefined)?.show_seats_remaining === true) {
      const { count } = await createAdminClient().from("registrations").select("id", { count: "exact", head: true })
        .eq("edition_id", edition.id).or("status.eq.confirmed,seat_held.eq.true");
      seats = seatsInfo(edition.capacity, count ?? 0);
    }
    return { fee, seats };
  } catch {
    return NONE;
  }
}
