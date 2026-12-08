import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured } from "@/modules/notifications/email";
import { parseMfaMode } from "@/lib/mfa";
import { parseProgramme } from "@/modules/events/programme";
import { evaluateReadiness, type ReadinessInput } from "./readiness-checks";

const db = () => createAdminClient();

export async function legalPagesState(): Promise<{ privacyPublished: boolean; termsPublished: boolean }> {
  const { data } = await db().from("content_pages").select("slug,status,body").in("slug", ["privacy", "terms"]);
  const ok = (slug: string) => (data ?? []).some((p: { slug: string; status: string; body: string }) => p.slug === slug && p.status === "published" && p.body.trim().length > 200);
  return { privacyPublished: ok("privacy"), termsPublished: ok("terms") };
}

export async function loadReadiness(editionId: string) {
  const [{ data: ed }, { data: pay }, { data: settings }, legal] = await Promise.all([
    db().from("event_editions").select("registration_open,ends_at,whatsapp_group_url").eq("id", editionId).maybeSingle(),
    db().from("payment_settings").select("enabled,fee_amount,config").eq("edition_id", editionId),
    db().from("site_settings").select("key,value").in("key", ["branding", "programme"]),
    legalPagesState(),
  ]);
  const enabled = (pay ?? []).filter((p: { enabled: boolean }) => p.enabled);
  const setting = (k: string) => (settings ?? []).find((s: { key: string }) => s.key === k)?.value as Record<string, unknown> | undefined;
  const branding = setting("branding") ?? {};
  const input: ReadinessInput = {
    registrationOpen: !!ed?.registration_open, hasEndTime: !!ed?.ends_at, whatsappGroupSet: !!ed?.whatsapp_group_url,
    methodEnabled: enabled.length > 0,
    feeConfigured: enabled.some((p: { fee_amount: string | number }) => Number(p.fee_amount) > 0),
    payoutDetails: enabled.some((p: { config: Record<string, unknown> }) => !!(p.config?.upi_id || p.config?.account_number)),
    emailConfigured: emailConfigured(), ...legal,
    logoUploaded: !!branding.logo_path, speakerUploaded: !!branding.speaker_path,
    mfaRequired: parseMfaMode(process.env.ADMIN_MFA) === "required",
    programmePublished: parseProgramme(setting("programme")) !== null,
  };
  return { input, checks: evaluateReadiness(input) };
}
