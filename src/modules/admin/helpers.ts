import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { ForbiddenError } from "@/lib/auth";
import { PermissionError } from "@/modules/payments/service";
import { CONTENT_TAG } from "@/modules/content/queries";

export const back = (path: string, kind: "ok" | "err", msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
export const text = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function audit(actor: string, action: string, entityType: string, entityId: string, before?: unknown, after?: unknown) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const { error } = await createAdminClient().from("audit_logs").insert({ actor_id: actor, action, entity_type: entityType, entity_id: entityId, before: before ?? null, after: after ?? null, ip, user_agent: h.get("user-agent")?.slice(0, 300) ?? null });
  if (error) throw new Error(error.message);
}

export const errMsg = (e: unknown) => {
  if (e instanceof ForbiddenError || e instanceof PermissionError) return "You don’t have permission for that action.";
  const m = e instanceof Error ? e.message : "";
  const known: Record<string, string> = {
    capacity_reached: "Capacity reached — enable the waiting list or raise capacity.", balance_due: "The full agreed amount must be received before approval.", invalid_state: "That isn’t allowed in the current state.",
    reason_required: "A reason is required.", invalid_amount: "Invalid amount.", payment_not_verified: "No verified payment — verify the payment first (super admin may override only when no agreed balance is set).",
    balance_total_locked: "The agreed total and currency cannot change after the first advance.", payment_in_progress: "A payment is already in progress; finish or resolve it before recording an advance.",
    edition_assignment_required: "Assign at least one edition to each registration or finance administrator.", invalid_edition_assignment: "One or more selected editions are invalid.",
    inactive_edition_assignment: "Only active editions can be newly assigned. Reload and choose an active edition.",
    admin_scope_migration_required: "Admin edition access is not configured in the database yet. Apply migration 0029, then retry.",
    admin_email_exists: "An account already uses that email address. Try another email.",
    admin_create_failed: "The account could not be created. Check the email and server-side Supabase Auth configuration.",
    admin_create_rollback_failed: "Creation failed and cleanup could not be confirmed. Check the administrator and Auth account lists before retrying.",
    invalid_input: "Please check the form: some values are missing or invalid.", slug_taken: "That URL slug is already used.", invalid_video_url: "Enter a valid video link from YouTube, Vimeo, Instagram, or Facebook.",
    invalid_media: "That file isn’t allowed (type or size).", duplicate_key: "That already exists.",
    edition_not_found: "That edition no longer matches this page. Reload and select it again.",
    edition_not_ready: "Set the edition status to Upcoming or Active before featuring it.",
    edition_not_public: "Enable this event for visitors before setting it as the default.",
    default_event_must_be_active: "Choose another default event before hiding this one from visitors.",
    legal_pages_required: "Publish the Privacy Policy and Terms pages (Content → Pages) before opening registration.",
    already_checked_in: "Already checked in.", email_not_configured: "Email isn’t configured yet — set EMAIL_PROVIDER_API_KEY and EMAIL_FROM on the server.", not_eligible: "Not eligible under the attendance rule.",
    delete_confirmation_required: "Type DELETE exactly to confirm this irreversible action.",
    payment_proof_cleanup_pending: "Participant data was deleted, but payment-proof files remain queued for cleanup. Use the cleanup option on the Participants page.",
    participant_not_found: "Participant was not found or has already been deleted.",
  };
  return Object.entries(known).find(([k]) => m.includes(k))?.[1] ?? "Something went wrong. Please try again.";
};
// Next's redirect() throws a control-flow error that must not be swallowed.
export const isRedirect = (e: unknown) => typeof e === "object" && e !== null && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");

export async function run(path: string, okMsg: string, fn: () => Promise<void>) {
  try { await fn(); } catch (e) { if (isRedirect(e)) throw e; back(path, "err", errMsg(e)); }
  revalidatePath("/admin", "layout");
  updateTag(CONTENT_TAG);
  back(path, "ok", okMsg);
}
