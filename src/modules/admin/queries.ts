import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { assignedEditionIds, getAdmin } from "@/lib/auth";
import { summarizePayments, summarizeRegistrations, type PayRow, type RegRow } from "./stats";
import { isSafeRegistrationImagePath, REGISTRATION_IMAGE_BUCKET } from "@/modules/registration/image-upload";

const db = () => createAdminClient();
export const PAGE_SIZE = 25;

export interface EditionLite { id: string; code: string; title: string; capacity: number; status: string; is_featured: boolean }

export async function listEditions(): Promise<EditionLite[]> {
  const { data, error } = await db().from("event_editions").select("id,code,title,capacity,status,is_featured").order("edition_number", { ascending: false });
  if (error) throw error; return data ?? [];
}
/** Selected edition from ?edition=<code>, else the featured one, else the newest. */
export async function resolveEdition(code?: string): Promise<{ edition: EditionLite | null; all: EditionLite[] }> {
  const admin = await getAdmin();
  if (!admin) return { edition: null, all: [] };
  const editions = await listEditions();
  const accessibleIds = admin.role === "super_admin" ? null : new Set(await assignedEditionIds(admin.adminId));
  const all = accessibleIds ? editions.filter((edition) => accessibleIds.has(edition.id)) : editions;
  const edition = code
    ? all.find((e) => e.code === code) ?? null
    : all.find((e) => e.is_featured) ?? all[0] ?? null;
  return { edition, all };
}

export async function dashboard(edition: EditionLite, includeFinance = true, includeRegistrations = true) {
  const d = db();
  const [regs, att, pays, advances] = await Promise.all([
    includeRegistrations
      ? d.from("registrations").select("status,category,seat_held").eq("edition_id", edition.id).limit(10000)
      : Promise.resolve(null),
    includeRegistrations
      ? d.from("attendance").select("id,registrations!inner(edition_id)", { count: "exact", head: true }).eq("registrations.edition_id", edition.id)
      : Promise.resolve(null),
    includeFinance
      ? d.from("payments").select("status,amount,currency,registrations!inner(edition_id),refunds(amount)").eq("registrations.edition_id", edition.id).limit(10000)
      : Promise.resolve(null),
    includeFinance
      ? d.from("registration_advance_receipts").select("amount,currency,registrations!inner(edition_id)").eq("registrations.edition_id", edition.id).limit(10000)
      : Promise.resolve(null),
  ]);
  let regSummary = summarizeRegistrations([], edition.capacity);
  if (regs && att) {
    if (regs.error) throw regs.error;
    if (att.error) throw att.error;
    regSummary = summarizeRegistrations((regs.data ?? []) as RegRow[], edition.capacity, att.count ?? 0);
  }
  const payRows: PayRow[] = [];
  if (pays && advances) {
    if (pays.error) throw pays.error;
    if (advances.error) throw advances.error;
    payRows.push(...(pays.data ?? []).map((p: { status: string; amount: string | number; currency: string; refunds: { amount: string | number }[] }) =>
      ({ status: p.status, amount: Number(p.amount), currency: String(p.currency).trim(), refunded: (p.refunds ?? []).reduce((s, x) => s + Number(x.amount), 0) })));
    payRows.push(...(advances.data ?? []).map((p: { amount: string | number; currency: string }) =>
      ({ status: "verified", amount: Number(p.amount), currency: String(p.currency).trim(), refunded: 0 })));
  }
  return { reg: regSummary, pay: summarizePayments(payRows) };
}

export interface RegFilters { q?: string; status?: string; category?: string; page?: number }
const SELECT = "id,reference,status,category,created_at,details_snapshot,participants!inner(full_name,email,mobile,organization,city),payments(status,created_at)";

export async function listRegistrations(editionId: string, f: RegFilters, paged = true, includeContactSearch = true) {
  let q = db().from("registrations").select(SELECT, { count: "exact" }).eq("edition_id", editionId).order("created_at", { ascending: false });
  if (f.status) q = q.eq("status", f.status);
  if (f.category) q = q.eq("category", f.category);
  if (f.q) {
    const t = f.q.replace(/[%,()*\\]/g, " ").trim();
    if (t && includeContactSearch) q = q.or(`full_name.ilike.%${t}%,email.ilike.%${t}%,mobile.ilike.%${t}%,organization.ilike.%${t}%`, { referencedTable: "participants" });
    else if (t) q = q.ilike("reference", `%${t}%`);
  }
  if (paged) { const p = Math.max(1, f.page ?? 1); q = q.range((p - 1) * PAGE_SIZE, p * PAGE_SIZE - 1); } else q = q.limit(10000);
  const { data, count, error } = await q;
  if (error) throw error;
  return { rows: (data ?? []) as unknown as RegistrationRow[], total: count ?? 0 };
}

export interface RegistrationRow {
  id: string; reference: string; status: string; category: string | null; created_at: string; details_snapshot: Record<string, unknown>;
  participants: { full_name: string; email: string | null; mobile: string | null; organization: string | null; city: string | null };
  payments: { status: string; created_at: string }[];
}
export const latestPayment = (r: RegistrationRow) => [...(r.payments ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;

export interface RegistrationDetailRow {
  id: string;
  reference: string;
  status: string;
  edition_id: string;
  category: string | null;
  created_at: string;
  previous_participation: boolean;
  agreed_total: number | string | null;
  agreed_currency: string | null;
  details_snapshot?: unknown;
  participants: {
    id: string;
    full_name: string;
    email?: string | null;
    mobile?: string | null;
    whatsapp?: string | null;
    organization?: string | null;
    designation?: string | null;
    department?: string | null;
    city?: string | null;
  };
  event_editions: { code: string; title: string };
}

export async function registrationDetail(id: string, withPayments: boolean, withParticipantDetails = true) {
  const d = db();
  const participantFields = withParticipantDetails ? "full_name,email,mobile,whatsapp,organization,designation,department,city" : "full_name";
  const fields = `id,reference,status,edition_id,category,created_at,previous_participation,agreed_total,agreed_currency,${withParticipantDetails ? "details_snapshot," : ""}participants(id,${participantFields}),event_editions(code,title)`;
  const { data: rawReg, error } = await d.from("registrations").select(fields).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!rawReg) return null;
  const reg = rawReg as unknown as RegistrationDetailRow;
  const [hist, att, pays, advances] = await Promise.all([
    withParticipantDetails ? d.from("registration_history").select("*").eq("registration_id", id).order("created_at")
      : Promise.resolve({ data: [], error: null }),
    withParticipantDetails ? d.from("attendance").select("*").eq("registration_id", id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    withPayments ? d.from("payments").select("*,payment_events(*),payment_proofs(*),refunds(*)").eq("registration_id", id).order("created_at", { ascending: false })
      : d.from("payments").select("id,status,method_code,created_at").eq("registration_id", id).order("created_at", { ascending: false }),
    withPayments ? d.from("registration_advance_receipts").select("*").eq("registration_id", id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const result of [hist, att, pays, advances]) if (result.error) throw result.error;
  return { reg, history: hist.data ?? [], attendance: att.data, payments: pays.data ?? [], advances: advances.data ?? [] };
}

export async function registrationEditionId(id: string): Promise<string | null> {
  const { data, error } = await db().from("registrations").select("edition_id").eq("id", id).maybeSingle();
  if (error) throw error;
  return data?.edition_id ?? null;
}

export async function paymentEditionId(id: string): Promise<string | null> {
  const { data, error } = await db().from("payments").select("registrations!inner(edition_id)").eq("id", id).maybeSingle();
  if (error) throw error;
  const registration = data?.registrations as unknown as { edition_id: string } | null;
  return registration?.edition_id ?? null;
}

export async function proofEditionId(id: string): Promise<string | null> {
  const { data, error } = await db().from("payment_proofs").select("payment_id").eq("id", id).maybeSingle();
  if (error) throw error;
  return data?.payment_id ? paymentEditionId(data.payment_id) : null;
}

export async function certificateEditionId(code: string): Promise<string | null> {
  const { data, error } = await db().from("certificates").select("registrations!inner(edition_id)")
    .eq("certificate_code", code).maybeSingle();
  if (error) throw error;
  const registration = data?.registrations as unknown as { edition_id: string } | null;
  return registration?.edition_id ?? null;
}

export async function paymentQueue(editionId: string, status?: string) {
  let q = db().from("payments").select("id,status,amount,currency,method_code,transaction_ref,created_at,registrations!inner(id,reference,edition_id,participants(full_name))")
    .eq("registrations.edition_id", editionId).order("created_at", { ascending: false }).limit(300);
  if (status === "needs_review") q = q.in("status", ["proof_submitted", "under_verification"]);
  else if (status) q = q.eq("status", status);
  const { data, error } = await q; if (error) throw error;
  return (data ?? []) as unknown as { id: string; status: string; amount: number; currency: string; method_code: string; transaction_ref: string | null; created_at: string; registrations: { id: string; reference: string; participants: { full_name: string } } }[];
}

export async function advanceReceiptQueue(editionId: string) {
  const { data, error } = await db().from("registration_advance_receipts")
    .select("id,amount,currency,transaction_ref,note,created_at,registrations!inner(id,reference,edition_id,participants(full_name))")
    .eq("registrations.edition_id", editionId).order("created_at", { ascending: false }).limit(300);
  if (error) throw error;
  return (data ?? []) as unknown as {
    id: string; amount: number | string; currency: string; transaction_ref: string | null; note: string | null;
    created_at: string; registrations: { id: string; reference: string; participants: { full_name: string } };
  }[];
}

export async function paymentSettings(editionId: string) {
  const { data, error } = await db().from("payment_settings").select("*,payment_methods(label,provider,sort_order)").eq("edition_id", editionId);
  if (error) throw error;
  return (data ?? []).sort((a: { payment_methods: { sort_order: number } }, b: { payment_methods: { sort_order: number } }) => a.payment_methods.sort_order - b.payment_methods.sort_order);
}
export async function suggestedRegistrationTotal(editionId: string) {
  const { data, error } = await db().from("payment_settings").select("fee_amount,currency")
    .eq("edition_id", editionId).eq("enabled", true).order("fee_amount").limit(1).maybeSingle();
  if (error) throw error;
  return data ? { total: Number(data.fee_amount), currency: data.currency.trim() } : null;
}
export class ReferralSchemaMissingError extends Error {
  constructor() {
    super("referral_schema_missing");
    this.name = "ReferralSchemaMissingError";
  }
}

const throwReferralQueryError = (error: { code?: string }) => {
  if (error.code === "42P01" || error.code === "42703" || error.code === "PGRST205" || error.code === "PGRST204") throw new ReferralSchemaMissingError();
  throw error;
};

export async function referralCodes(editionId: string) {
  const d = db();
  const { data, error } = await d.from("referral_codes")
    .select("id,code,offer_amount,max_uses,purged_uses,remark,active,created_at").eq("edition_id", editionId)
    .order("created_at", { ascending: false });
  if (error) throwReferralQueryError(error);
  return Promise.all((data ?? []).map(async (row: { id: string; code: string; offer_amount: number | string; max_uses: number; purged_uses: number; remark: string; active: boolean; created_at: string }) => {
    const { count, error: countError } = await d.from("referral_redemptions")
      .select("id", { count: "exact", head: true }).eq("referral_code_id", row.id);
    if (countError) throwReferralQueryError(countError);
    return { ...row, used_count: (count ?? 0) + row.purged_uses };
  }));
}
export async function editionFull(id: string) {
  const { data, error } = await db().from("event_editions").select("*").eq("id", id).maybeSingle();
  if (error) throw error; return data;
}
export async function auditLog(limit = 200) {
  const { data, error } = await db().from("audit_logs").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) throw error; return data ?? [];
}
export async function adminUsers() {
  const { data, error } = await db().from("admin_users").select("*").order("created_at");
  if (error) throw error;
  const { data: assignments, error: assignmentError } = await db().from("admin_edition_assignments").select("admin_user_id,edition_id");
  if (assignmentError) throw assignmentError;
  const byAdmin = new Map<string, string[]>();
  for (const assignment of assignments ?? []) {
    const current = byAdmin.get(assignment.admin_user_id) ?? [];
    current.push(assignment.edition_id);
    byAdmin.set(assignment.admin_user_id, current);
  }
  return (data ?? []).map((admin) => ({ ...admin, edition_ids: byAdmin.get(admin.id) ?? [] }));
}
export async function proofSignedUrl(proofId: string) {
  const { data: p } = await db().from("payment_proofs").select("storage_path").eq("id", proofId).maybeSingle();
  if (!p) return null;
  const { data } = await db().storage.from("private-payment-proofs").createSignedUrl(p.storage_path, 60);
  return data?.signedUrl ?? null;
}
export async function registrationImageSignedUrl(path: string, editionCode: string) {
  if (!isSafeRegistrationImagePath(path, editionCode)) return null;
  const { data, error } = await db().storage.from(REGISTRATION_IMAGE_BUCKET).createSignedUrl(path, 300);
  if (error) throw error;
  return data?.signedUrl ?? null;
}
