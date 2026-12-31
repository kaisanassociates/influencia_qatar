"use server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { rateLimitShared } from "@/lib/rate-limit";
import { headers } from "next/headers";
import { audit, back, run, text } from "./helpers";
import { notify, notifyAutoSend } from "@/modules/notifications/service";
import { registrationIdForPayment } from "@/modules/notifications/lookup";
import { getAdmin, requirePermission } from "@/lib/auth";
import { supabasePaymentRepository as payRepo } from "@/modules/payments/repository";
import { adminRecordRefund, adminRejectPayment, adminStartReview, adminVerifyPayment } from "@/modules/payments/service";
import { normalizePhone } from "@/modules/registration/schemas";
import { adminAccessScopeSchema, adminUserSchema, editionPublicSettingsSchema, editionSettingsSchema, editionSiteConfigSchema, istToIso, participantEditSchema, paymentSettingsSchema, referralCodeSchema, registrationAdvanceSchema, registrationReferenceSettingsSchema } from "./schemas";
import { paymentEditionId, proofEditionId, proofSignedUrl, registrationEditionId } from "./queries";
import { createHash } from "node:crypto";
import { legalPagesState } from "./readiness";
import { legalReady } from "./readiness-checks";
import { isSafeRegistrationImagePath, REGISTRATION_IMAGE_BUCKET } from "@/modules/registration/image-upload";

const db = () => createAdminClient();
const adminScopeErrorMessage = (error: { code: string; message: string }) => {
  const missingSchema = ["PGRST202", "PGRST205", "42883", "42P01"].includes(error.code)
    && /set_admin_access_scope|admin_edition_assignments/i.test(error.message);
  return missingSchema ? "admin_scope_migration_required" : error.message;
};
async function activeEditionIds(ids: string[]) {
  const uniqueIds = [...new Set(ids)];
  if (!uniqueIds.length) return [];
  const { data, error } = await db().from("event_editions").select("id").eq("status", "active").in("id", uniqueIds);
  if (error) throw new Error(error.message);
  if ((data ?? []).length !== uniqueIds.length) throw new Error("inactive_edition_assignment");
  return uniqueIds;
}
async function inactiveAssignedEditionIds(adminId: string) {
  const { data: assignments, error } = await db().from("admin_edition_assignments").select("edition_id").eq("admin_user_id", adminId);
  if (error) throw new Error(adminScopeErrorMessage(error));
  const ids = (assignments ?? []).map((assignment) => assignment.edition_id);
  if (!ids.length) return [];
  const { data, error: editionsError } = await db().from("event_editions").select("id").in("id", ids).neq("status", "active");
  if (editionsError) throw new Error(editionsError.message);
  return (data ?? []).map((edition) => edition.id);
}
async function removePurgedStorage(paths: string[]) {
  const client = db();
  const imagePrefix = "registration-image:";
  const imagePaths = paths.filter((path) => path.startsWith(imagePrefix)).map((path) => path.slice(imagePrefix.length));
  const proofPaths = paths.filter((path) => !path.startsWith(imagePrefix));
  for (const [bucket, objects] of [["private-payment-proofs", proofPaths], [REGISTRATION_IMAGE_BUCKET, imagePaths]] as const) {
    for (let i = 0; i < objects.length; i += 100) {
      const { error } = await client.storage.from(bucket).remove(objects.slice(i, i + 100));
      if (error) throw error;
    }
  }
}
function participantRegistrationImagePaths(rows: { details_snapshot: unknown }[]) {
  const paths: string[] = [];
  for (const row of rows) {
    if (typeof row.details_snapshot !== "object" || row.details_snapshot === null || Array.isArray(row.details_snapshot)) continue;
    const snapshot = row.details_snapshot as Record<string, unknown>;
    const fields = Array.isArray(snapshot.form_snapshot) ? snapshot.form_snapshot : [];
    const answers = typeof snapshot.custom_answers === "object" && snapshot.custom_answers !== null && !Array.isArray(snapshot.custom_answers)
      ? snapshot.custom_answers as Record<string, unknown>
      : {};
    for (const field of fields) {
      if (typeof field !== "object" || field === null || !("key" in field) || !("kind" in field) || field.kind !== "image_upload" || typeof field.key !== "string") continue;
      const path = answers[field.key];
      if (typeof path === "string" && isSafeRegistrationImagePath(path)) paths.push(`registration-image:${path}`);
    }
  }
  return paths;
}

// ---------- auth ----------
export async function signIn(fd: FormData) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const email = text(fd, "email").trim().toLowerCase();
  const acct = createHash("sha256").update(email).digest("hex").slice(0, 24);
  // Two limiters: per network and per account (so a distributed guesser can't hammer one admin either).
  if (!(await rateLimitShared(`login:${ip}`, 8, 10 * 60_000)) || !(await rateLimitShared(`login-acct:${acct}`, 8, 15 * 60_000))) back("/admin/login", "err", "Too many attempts. Try again in a few minutes.");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: text(fd, "password") });
  // One generic message for every failure, including "valid user but not an admin", so the form reveals nothing.
  if (error) back("/admin/login", "err", "Invalid email or password.");
  const a = await getAdmin();
  if (!a) { await supabase.auth.signOut(); back("/admin/login", "err", "Invalid email or password."); }
  await audit(a!.adminId, "auth.login", "admin_user", a!.adminId);
  redirect("/admin");
}
export async function signOut() { const supabase = await createClient(); await supabase.auth.signOut(); redirect("/admin/login"); }

// ---------- registrations ----------
export async function approveRegistration(fd: FormData) {
  const id = text(fd, "id"); const path = `/admin/participants/${id}`;
  await run(path, "Registration processed.", async () => {
    const editionId = await registrationEditionId(id);
    if (!editionId) throw new Error("registration_not_found");
    const a = await requirePermission("registrations.review", editionId);
    const { data: pays } = await db().from("payments").select("status").eq("registration_id", id);
    const verified = (pays ?? []).some((p: { status: string }) => p.status === "verified");
    const finance = await payRepo.getRegistrationFinance(id);
    if (finance && finance.balanceDue > 0) throw new Error("balance_due");
    const override = text(fd, "override") === "on" && a.role === "super_admin";
    if (!finance && !verified && !override) throw new Error("payment_not_verified");
    const { data, error } = await db().rpc("confirm_registration", { p_registration: id, p_actor: a.adminId });
    if (error) throw new Error(error.message);
    await audit(a.adminId, override && !verified ? "registration.approved_override" : "registration.approved", "registration", id, null, { result: data });
    if (data === "confirmed") {
      await notify("registration_approved", id);
      await notifyAutoSend("registration_approved", id);
    }
  });
}
export async function changeRegistrationStatus(fd: FormData) {
  const id = text(fd, "id"); const status = text(fd, "status"); const path = `/admin/participants/${id}`;
  await run(path, "Status updated.", async () => {
    const editionId = await registrationEditionId(id);
    if (!editionId) throw new Error("registration_not_found");
    const a = await requirePermission("registrations.review", editionId);
    if (!["rejected", "cancelled", "waitlisted"].includes(status)) throw new Error("invalid_state");
    const { error } = await db().rpc("set_registration_status", { p_registration: id, p_status: status, p_actor: a.adminId, p_note: text(fd, "note") });
    if (error) throw new Error(error.message);
    await audit(a.adminId, `registration.${status}`, "registration", id, null, { note: text(fd, "note") });
    if (status === "rejected") await notify("registration_rejected", id, { reason: text(fd, "note") });
  });
}
export async function updateParticipant(fd: FormData) {
  const regId = text(fd, "regId"); const pid = text(fd, "participantId"); const path = `/admin/participants/${regId}`;
  await run(path, "Participant updated.", async () => {
    const editionId = await registrationEditionId(regId);
    if (!editionId) throw new Error("registration_not_found");
    const a = await requirePermission("participants.write", editionId);
    const p = participantEditSchema.safeParse(Object.fromEntries(fd));
    const mobile = p.success && p.data.mobile ? normalizePhone(p.data.mobile) : null;
    const wa = p.success && p.data.whatsapp ? normalizePhone(p.data.whatsapp) : null;
    if (!p.success || (p.data.mobile && !mobile) || (p.data.whatsapp && !wa)) throw new Error("invalid_input");
    const { data: before, error: readError } = await db().from("participants").select("*").eq("id", pid).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!before || (!before.email && !mobile)) throw new Error("invalid_input");
    const patch = { ...p.data, mobile, whatsapp: wa };
    const { error } = await db().from("participants").update(patch).eq("id", pid);
    if (error) throw new Error(error.message);
    await audit(a.adminId, "participant.updated", "participant", pid, before, patch);
  });
}
export async function deleteParticipant(fd: FormData) {
  await run("/admin/participants", "Participant and linked records permanently deleted.", async () => {
    const a = await requirePermission("participants.delete");
    const participantId = text(fd, "participantId");
    if (a.role !== "super_admin" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(participantId)) throw new Error("invalid_input");
    if (text(fd, "confirm") !== "DELETE") throw new Error("delete_confirmation_required");
    const client = db();
    const { data: registrations, error: registrationError } = await client.from("registrations")
      .select("details_snapshot").eq("participant_id", participantId);
    if (registrationError) throw new Error(registrationError.message);
    const { data: result, error } = await client.rpc("purge_participant_records", {
      p_participant: participantId,
      p_actor: a.adminId,
    });
    if (error) throw new Error(error.message);
    const paths = [
      ...((result as { proof_paths?: string[] } | null)?.proof_paths ?? []),
      ...participantRegistrationImagePaths(registrations ?? []),
    ];
    try {
      await removePurgedStorage(paths);
      if (paths.length) {
        const { error: cleanupError } = await client.from("participant_purge_storage_cleanup").delete().in("object_path", paths);
        if (cleanupError) throw cleanupError;
      }
    } catch {
      throw new Error("payment_proof_cleanup_pending");
    }
  });
}
export async function retryPurgedProofCleanup() {
  await run("/admin/participants", "Purged participant-file cleanup finished.", async () => {
    const a = await requirePermission("participants.delete");
    let cleaned = 0;
    while (true) {
      const client = db();
      const { data, error } = await client.from("participant_purge_storage_cleanup")
        .select("object_path").order("created_at").limit(100);
      if (error) throw new Error(error.message);
      const paths = (data ?? []).map((row) => row.object_path);
      if (!paths.length) break;
      await removePurgedStorage(paths);
      const { error: cleanupError } = await client.from("participant_purge_storage_cleanup").delete().in("object_path", paths);
      if (cleanupError) throw new Error(cleanupError.message);
      cleaned += paths.length;
    }
    await audit(a.adminId, "participant.purge_storage_cleanup", "participant_purge_storage_cleanup", "pending", null, { count: cleaned });
  });
}

// ---------- payments ----------
const actor = (a: { adminId: string; role: import("@/lib/rbac").Role }) => ({ id: a.adminId, role: a.role });
export async function reviewPayment(fd: FormData) {
  const path = text(fd, "back"); const id = text(fd, "paymentId");
  await run(path, "Review started.", async () => {
    const editionId = await paymentEditionId(id);
    if (!editionId) throw new Error("invalid_payment");
    const a = await requirePermission("payments.verify", editionId);
    await adminStartReview(actor(a), id, payRepo);
  });
}
export async function verifyPayment(fd: FormData) {
  const path = text(fd, "back"); const id = text(fd, "paymentId");
  await run(path, "Payment verified.", async () => {
    const editionId = await paymentEditionId(id);
    if (!editionId) throw new Error("invalid_payment");
    const a = await requirePermission("payments.verify", editionId);
    await adminVerifyPayment(actor(a), id, payRepo);
    const regId = await registrationIdForPayment(id);
    if (regId) await notifyAutoSend("payment_verified", regId);
  });
}
export async function rejectPayment(fd: FormData) {
  const path = text(fd, "back"); const id = text(fd, "paymentId");
  await run(path, "Payment rejected.", async () => {
    const editionId = await paymentEditionId(id);
    if (!editionId) throw new Error("invalid_payment");
    const a = await requirePermission("payments.verify", editionId); await adminRejectPayment(actor(a), id, text(fd, "reason"), payRepo);
    const regId = await registrationIdForPayment(id); if (regId) await notify("payment_rejected", regId, { reason: text(fd, "reason") });
  });
}
export async function refundPayment(fd: FormData) {
  const path = text(fd, "back"); const id = text(fd, "paymentId");
  await run(path, "Refund recorded.", async () => {
    const editionId = await paymentEditionId(id);
    if (!editionId) throw new Error("invalid_payment");
    const a = await requirePermission("payments.refund", editionId);
    const amount = Number(text(fd, "amount")); if (!(amount > 0)) throw new Error("invalid_amount");
    await adminRecordRefund(actor(a), id, amount, text(fd, "reason").trim() || "Refund", payRepo);
  });
}
/** Short-lived (60 s) signed link; permission-checked and audited each time. */
export async function openProof(proofId: string): Promise<string | null> {
  const editionId = await proofEditionId(proofId);
  if (!editionId) throw new Error("invalid_payment");
  const a = await requirePermission("payments.read", editionId);
  const url = await proofSignedUrl(proofId);
  if (url) await audit(a.adminId, "payment.proof_viewed", "payment_proof", proofId);
  return url;
}

export async function recordRegistrationAdvance(fd: FormData) {
  const id = text(fd, "id"); const path = `/admin/participants/${id}`;
  await run(path, "Advance receipt recorded and seat reserved.", async () => {
    const parsed = registrationAdvanceSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) throw new Error("invalid_input");
    const editionId = await registrationEditionId(id);
    if (!editionId) throw new Error("registration_not_found");
    const a = await requirePermission("payments.verify", editionId);
    const { data, error } = await db().rpc("record_registration_advance", {
      p_registration: id, p_total: parsed.data.agreed_total, p_amount: parsed.data.amount,
      p_currency: parsed.data.currency, p_transaction_ref: parsed.data.transaction_ref || null,
      p_note: parsed.data.note || null, p_actor: a.adminId,
    });
    if (error) throw new Error(error.message);
    await audit(a.adminId, "registration.advance_recorded", "registration", id, null, {
      amount: parsed.data.amount, agreed_total: parsed.data.agreed_total, currency: parsed.data.currency,
      balance_due: Number(data), transaction_ref: parsed.data.transaction_ref || null,
    });
  });
}

// ---------- settings ----------
export async function saveEditionSettings(fd: FormData) {
  const id = text(fd, "editionId"); const code = text(fd, "code"); const path = `/admin/settings/event?edition=${code}`;
  await run(path, "Event settings saved.", async () => {
    const a = await requirePermission("events.manage");
    const p = editionSettingsSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new Error("invalid_input");
    const { data: before, error: beforeError } = await db().from("event_editions").select("*").eq("id", id).eq("code", code).maybeSingle();
    if (beforeError) throw new Error(beforeError.message);
    if (!before) throw new Error("edition_not_found");
    // Registration can't be opened (or kept open on a fresh edit) until the Privacy Policy and Terms are actually published.
    if (p.data.registration_open && !legalReady(await legalPagesState())) throw new Error("legal_pages_required");
    const patch = { ...p.data, whatsapp_group_url: p.data.whatsapp_group_url || null, registration_deadline: istToIso(p.data.registration_deadline), starts_at: istToIso(p.data.starts_at), ends_at: istToIso(p.data.ends_at) };
    const { data: updated, error } = await db().from("event_editions").update(patch).eq("id", id).eq("code", code).select("id").maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) throw new Error("edition_not_found");
    await audit(a.adminId, "edition.updated", "edition", id, before, patch);
  });
}
export async function setFeaturedEdition(fd: FormData) {
  const id = text(fd, "editionId"); const code = text(fd, "code");
  await run("/admin/settings/editions", "Featured edition changed.", async () => {
    const a = await requirePermission("events.manage");
    const { data: target, error: targetError } = await db().from("event_editions")
      .select("id,code,title,status,public_active").eq("id", id).eq("code", code).maybeSingle();
    if (targetError) throw new Error(targetError.message);
    if (!target) throw new Error("edition_not_found");
    if (!target.public_active) throw new Error("edition_not_public");
    const { data: current, error: currentError } = await db().from("event_editions")
      .select("id,code,title").eq("is_featured", true).maybeSingle();
    if (currentError) throw new Error(currentError.message);
    const { error } = await db().rpc("set_featured_edition", { p_edition_id: id });
    if (error) throw new Error(error.message);
    await audit(a.adminId, "edition.featured", "edition", id, current, target);
  });
}
export async function saveEditionPublicSettings(fd: FormData) {
  const code = text(fd, "code");
  await run("/admin/settings/editions", "Public event settings saved.", async () => {
    const a = await requirePermission("events.manage");
    const parsed = editionPublicSettingsSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) throw new Error("invalid_input");
    const { editionId, ...patch } = parsed.data;
    const { data: before, error: readError } = await db().from("event_editions")
      .select("public_name,public_slug,public_order,public_active").eq("id", editionId).eq("code", code).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!before) throw new Error("edition_not_found");
    if (!patch.public_active && before.public_active) {
      const { data: current } = await db().from("event_editions").select("id").eq("is_featured", true).maybeSingle();
      if (current?.id === editionId) throw new Error("default_event_must_be_active");
    }
    const { error } = await db().from("event_editions").update(patch).eq("id", editionId).eq("code", code);
    if (error) throw new Error(error.message);
    await audit(a.adminId, "edition.public_settings_updated", "edition", editionId, before, patch);
  });
}
export async function saveEditionSiteConfig(fd: FormData) {
  const code = text(fd, "code");
  const path = `/admin/settings/edition-site?edition=${encodeURIComponent(code)}`;
  await run(path, fd.get("publish") === "true" ? "Edition site settings published." : "Draft saved.", async () => {
    const a = await requirePermission("events.manage");
    const parsed = editionSiteConfigSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) throw new Error("invalid_input");
    const d = parsed.data;
    const { data: target, error: targetError } = await db().from("event_editions")
      .select("site_config").eq("id", d.editionId).eq("code", d.code).maybeSingle();
    if (targetError) throw new Error(targetError.message);
    if (!target) throw new Error("edition_not_found");
    const { data: draft, error: draftError } = await db().from("event_edition_site_drafts")
      .select("config").eq("edition_id", d.editionId).maybeSingle();
    if (draftError) throw new Error(draftError.message);
    const base = (draft?.config ?? target.site_config ?? {}) as Record<string, unknown>;
    const oldBranding = typeof base.branding === "object" && base.branding !== null ? base.branding as Record<string, unknown> : {};
    const next = {
      ...base,
      branding: {
        ...oldBranding, logo_path: d.logo_path, logo_alt: d.logo_alt, speaker_path: d.speaker_path,
        speaker_alt: d.speaker_alt, speaker_style: d.speaker_style, flag_path: d.flag_path, skyline_path: d.skyline_path,
      },
      theme: {
        primary: d.primary, secondary: d.secondary, deep: d.deep, surface: d.surface, text: d.text,
        accent: d.accent, gradient_start: d.gradient_start, gradient_end: d.gradient_end,
      },
      pattern: { type: d.pattern_type, color: d.pattern_color, size: d.pattern_size },
      brochure_path: d.brochure_path || null,
    };
    if (fd.get("publish") === "true") {
      const { error } = await db().from("event_editions").update({ site_config: next }).eq("id", d.editionId).eq("code", d.code);
      if (error) throw new Error(error.message);
      const { error: deleteError } = await db().from("event_edition_site_drafts").delete().eq("edition_id", d.editionId);
      if (deleteError) throw new Error(deleteError.message);
    } else {
      const { error } = await db().from("event_edition_site_drafts").upsert({ edition_id: d.editionId, config: next, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    }
    await audit(a.adminId, fd.get("publish") === "true" ? "edition.site_config_published" : "edition.site_config_drafted", "edition", d.editionId);
  });
}
export async function savePaymentSettings(fd: FormData) {
  const editionId = text(fd, "editionId"); const method = text(fd, "method"); const path = `/admin/settings/payments?edition=${text(fd, "code")}`;
  await run(path, `${method} settings saved.`, async () => {
    const a = await requirePermission("payments.configure");
    const p = paymentSettingsSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new Error("invalid_input");
    const d = p.data;
    const { data: cur } = await db().from("payment_settings").select("*").eq("edition_id", editionId).eq("method_code", method).maybeSingle();
    const config = Object.fromEntries(Object.entries({ upi_id: d.upi_id, payee_name: d.payee_name, instructions: d.instructions, account_name: d.account_name, account_number: d.account_number, iban: d.iban, swift_code: d.swift_code, ifsc: d.ifsc, bank_name: d.bank_name, branch: d.branch }).filter(([, v]) => v));
    const discounts = d.discount_label && d.discount_type && d.discount_value ? [{ label: d.discount_label, type: d.discount_type, value: d.discount_value, ...(d.discount_until ? { valid_until: istToIso(d.discount_until) } : {}) }] : [];
    if (d.enabled && method.startsWith("upi") && !config.upi_id) throw new Error("invalid_input");
    const row = { edition_id: editionId, method_code: method, enabled: d.enabled, fee_amount: d.fee_amount, currency: d.currency, deadline: istToIso(d.deadline), verification_mode: d.verification_mode, config, discounts, version: (cur?.version ?? 0) + 1, updated_at: new Date().toISOString() };
    const { error } = await db().from("payment_settings").upsert(row, { onConflict: "edition_id,method_code" });
    if (error) throw new Error(error.message);
    await audit(a.adminId, "payment_settings.updated", "payment_settings", `${editionId}:${method}`, cur, row);
  });
}

export async function saveRegistrationReferenceSettings(fd: FormData) {
  const editionCode = text(fd, "edition_code");
  const path = `/admin/settings/registration-ids?edition=${encodeURIComponent(editionCode)}`;
  await run(path, "Registration ID pattern saved for this edition.", async () => {
    const a = await requirePermission("settings.manage");
    const p = registrationReferenceSettingsSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new Error("invalid_input");
    const { data: edition, error: editionError } = await db().from("event_editions")
      .select("id,code,title").eq("id", p.data.edition_id).eq("code", p.data.edition_code).maybeSingle();
    if (editionError) throw new Error(editionError.message);
    if (!edition) throw new Error("edition_not_found");
    const { data: before, error: readError } = await db().from("registration_reference_settings")
      .select("prefix,digits").eq("edition_id", p.data.edition_id).maybeSingle();
    if (readError) throw new Error(readError.message);
    const settings = { edition_id: p.data.edition_id, prefix: p.data.prefix, digits: p.data.digits };
    const { error } = await db().from("registration_reference_settings").upsert(settings, { onConflict: "edition_id" });
    if (error) throw new Error(error.message);
    await audit(a.adminId, "registration_reference.updated", "edition", p.data.edition_id, before, settings);
  });
}

export async function createReferralCode(fd: FormData) {
  const editionCode = text(fd, "editionCode");
  const path = `/admin/settings/referrals?edition=${encodeURIComponent(editionCode)}`;
  await run(path, "Referral code created.", async () => {
    const a = await requirePermission("payments.configure");
    const p = referralCodeSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) throw new Error("invalid_input");
    const { data: edition, error: editionError } = await db().from("event_editions")
      .select("code").eq("id", p.data.edition_id).maybeSingle();
    if (editionError) throw new Error(editionError.message);
    if (!edition || edition.code !== editionCode) throw new Error("invalid_input");
    const row = { ...p.data, created_by: a.adminId };
    const { data, error } = await db().from("referral_codes").insert(row).select("id").single();
    if (error?.code === "23505") throw new Error("duplicate_key");
    if (error) throw new Error(error.message);
    if (!data) throw new Error("create_failed");
    await audit(a.adminId, "referral_code.created", "referral_code", data.id, null, {
      code: p.data.code, edition_id: p.data.edition_id, offer_amount: p.data.offer_amount, max_uses: p.data.max_uses, remark: p.data.remark,
    });
  });
}

// ---------- admin users (super admin only) ----------
export async function createAdminUser(fd: FormData) {
  await run("/admin/admins", "Administrator created. Share the temporary password securely.", async () => {
    const a = await requirePermission("admins.manage");
    const p = adminUserSchema.safeParse({ ...Object.fromEntries(fd), edition_ids: fd.getAll("edition_ids") });
    if (!p.success) throw new Error(p.error.issues.some((issue) => issue.message === "edition_assignment_required") ? "edition_assignment_required" : "invalid_input");
    const editionIds = p.data.role === "super_admin" ? [] : await activeEditionIds(p.data.edition_ids);
    const { data, error } = await db().auth.admin.createUser({ email: p.data.email, password: p.data.password, email_confirm: true });
    if (error || !data.user) {
      const message = error?.message ?? "";
      if (/already registered|already exists|user exists/i.test(message)) throw new Error("admin_email_exists");
      throw new Error("admin_create_failed");
    }
    const { data: admin, error: adminError } = await db().from("admin_users")
      .insert({ auth_user_id: data.user.id, role_code: p.data.role, display_name: p.data.display_name }).select("id").single();
    if (adminError || !admin) {
      const { error: cleanupError } = await db().auth.admin.deleteUser(data.user.id);
      if (cleanupError) throw new Error("admin_create_rollback_failed");
      throw new Error(adminError?.code === "23505" ? "admin_email_exists" : "admin_create_failed");
    }
    const { error: scopeError } = await db().rpc("set_admin_access_scope", {
      p_admin_id: admin.id, p_role: p.data.role, p_active: true,
      p_edition_ids: editionIds,
    });
    if (scopeError) {
      const { error: deleteAdminError } = await db().from("admin_users").delete().eq("id", admin.id);
      const { error: deleteAuthError } = await db().auth.admin.deleteUser(data.user.id);
      if (deleteAdminError || deleteAuthError) throw new Error("admin_create_rollback_failed");
      throw new Error(adminScopeErrorMessage(scopeError));
    }
    await audit(a.adminId, "admin.created", "admin_user", data.user.id, null, { email: p.data.email, role: p.data.role });
  });
}
export async function updateAdminUser(fd: FormData) {
  await run("/admin/admins", "Administrator updated.", async () => {
    const a = await requirePermission("admins.manage");
    const parsed = adminAccessScopeSchema.safeParse({
      ...Object.fromEntries(fd), id: text(fd, "id"), active: text(fd, "active") === "on",
      edition_ids: fd.getAll("edition_ids"),
    });
    if (!parsed.success) throw new Error(parsed.error.issues.some((issue) => issue.message === "edition_assignment_required") ? "edition_assignment_required" : "invalid_input");
    let editionIds: string[] = [];
    if (parsed.data.role !== "super_admin") {
      const retainedInactiveIds = await inactiveAssignedEditionIds(parsed.data.id);
      const retainedInactive = new Set(retainedInactiveIds);
      const requestedActiveIds = parsed.data.edition_ids.filter((id) => !retainedInactive.has(id));
      editionIds = [...new Set([...await activeEditionIds(requestedActiveIds), ...retainedInactiveIds])];
    }
    const { data: before, error: beforeError } = await db().from("admin_users").select("role_code,active").eq("id", parsed.data.id).maybeSingle();
    if (beforeError) throw new Error(beforeError.message);
    if (!before) throw new Error("admin_not_found");
    const { error } = await db().rpc("set_admin_access_scope", {
      p_admin_id: parsed.data.id, p_role: parsed.data.role, p_active: parsed.data.active,
      p_edition_ids: editionIds,
    });
    if (error) throw new Error(adminScopeErrorMessage(error));
    await audit(a.adminId, "admin.updated", "admin_user", parsed.data.id, before, {
      role: parsed.data.role, active: parsed.data.active, edition_ids: parsed.data.edition_ids,
    });
  });
}
