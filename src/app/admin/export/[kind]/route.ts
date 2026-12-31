import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ForbiddenError, requirePermission } from "@/lib/auth";
import { latestPayment, listRegistrations, resolveEdition } from "@/modules/admin/queries";
import { toCsv } from "@/modules/admin/csv";
import { attendanceReport, attendedOf } from "@/modules/attendance/service";
import { listCertificates } from "@/modules/certificates/service";

// Bulk PDF / export work can exceed the platform default timeout.
export const maxDuration = 60;

function customResponses(snapshot: Record<string, unknown>) {
  const rawFields = snapshot.form_snapshot;
  const fields = Array.isArray(rawFields) ? rawFields.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null) : [];
  const rawAnswers = snapshot.custom_answers;
  const answers: Record<string, unknown> = {};
  if (typeof rawAnswers === "object" && rawAnswers !== null && !Array.isArray(rawAnswers)) {
    for (const [key, value] of Object.entries(rawAnswers)) answers[key] = value;
  }
  const customFields = fields.flatMap((item) =>
    typeof item.key === "string" && item.key.startsWith("custom_") && typeof item.label === "string"
      ? [{ key: item.key, label: item.label, imageUpload: item.kind === "image_upload" }]
      : []);
  return { fields: customFields, answers };
}

function exportAnswer(value: unknown, imageUpload = false) {
  if (imageUpload) return value ? "Image uploaded" : "";
  if (Array.isArray(value)) return value.map(String).join(", ");
  return value === null || value === undefined ? "" : String(value);
}

function categoryLabel(snapshot: Record<string, unknown>, category: string | null) {
  if (!category) return "";
  const rawFields = snapshot.form_snapshot;
  if (!Array.isArray(rawFields)) return category;
  const field = rawFields.find((item: unknown) => typeof item === "object" && item !== null && "key" in item && item.key === "category");
  if (typeof field !== "object" || field === null || !("options" in field) || !Array.isArray(field.options)) return category;
  const option = field.options.find((item: unknown) => typeof item === "object" && item !== null && "value" in item && item.value === category);
  return typeof option === "object" && option !== null && "label" in option && typeof option.label === "string" ? option.label : category;
}

export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  const url = new URL(req.url);
  try {
    const permissions = {
      registrations: "participants.read", payments: "reports.finance",
      attendance: "attendance.manage", certificates: "certificates.manage",
    } as const;
    if (!Object.prototype.hasOwnProperty.call(permissions, kind)) return NextResponse.json({ error: "unknown_export" }, { status: 404 });
    const permission = permissions[kind as keyof typeof permissions];
    const { edition } = await resolveEdition(url.searchParams.get("edition") ?? undefined);
    if (!edition) return NextResponse.json({ error: "no_edition" }, { status: 404 });
    const a = await requirePermission(permission, edition.id);
    let csv: string;
    if (kind === "registrations") {
      const { rows } = await listRegistrations(edition.id, { q: url.searchParams.get("q") ?? undefined, status: url.searchParams.get("status") ?? undefined, category: url.searchParams.get("category") ?? undefined }, false);
      const responseRows = rows.map((row) => customResponses(row.details_snapshot));
      const responseColumns = new Map<string, { label: string; imageUpload: boolean }>();
      responseRows.forEach(({ fields }) => fields.forEach(({ key, label, imageUpload }) => {
        if (!responseColumns.has(key)) responseColumns.set(key, { label, imageUpload });
      }));
      const responseFields = [...responseColumns].map(([key, value]) => ({ key, ...value }));
      csv = toCsv(
        ["Registration ID", "Name", "Email", "Mobile", "Organization", "City", "Category", "Registration status", "Payment status", "Registered at", ...responseFields.map((item) => item.label)],
        rows.map((r, index) => [
          r.reference, r.participants.full_name, r.participants.email, r.participants.mobile, r.participants.organization, r.participants.city,
          categoryLabel(r.details_snapshot, r.category), r.status, latestPayment(r)?.status ?? "", r.created_at,
          ...responseFields.map((item) => exportAnswer(responseRows[index].answers[item.key], item.imageUpload)),
        ]),
      );
    } else if (kind === "payments") {
      const [payments, advances] = await Promise.all([
        createAdminClient().from("payments").select("status,method_code,amount,currency,transaction_ref,verified_at,created_at,registrations!inner(reference,edition_id,participants(full_name)),refunds(amount)").eq("registrations.edition_id", edition.id).limit(10000),
        createAdminClient().from("registration_advance_receipts").select("amount,currency,transaction_ref,created_at,registrations!inner(reference,edition_id,participants(full_name))").eq("registrations.edition_id", edition.id).limit(10000),
      ]);
      if (payments.error) throw payments.error;
      if (advances.error) throw advances.error;
      csv = toCsv(["Registration ID", "Name", "Method", "Status", "Amount", "Currency", "Refunded", "Transaction ref", "Verified at", "Created at"],
        [
          ...((payments.data ?? []) as unknown as { status: string; method_code: string; amount: number; currency: string; transaction_ref: string | null; verified_at: string | null; created_at: string; registrations: { reference: string; participants: { full_name: string } }; refunds: { amount: number }[] }[]).map((p) =>
            [p.registrations.reference, p.registrations.participants.full_name, p.method_code, p.status, p.amount, String(p.currency).trim(), (p.refunds ?? []).reduce((s, r) => s + Number(r.amount), 0), p.transaction_ref, p.verified_at, p.created_at]),
          ...((advances.data ?? []) as unknown as { amount: number; currency: string; transaction_ref: string | null; created_at: string; registrations: { reference: string; participants: { full_name: string } } }[]).map((receipt) =>
            [receipt.registrations.reference, receipt.registrations.participants.full_name, "advance", "verified", receipt.amount, String(receipt.currency).trim(), 0, receipt.transaction_ref, receipt.created_at, receipt.created_at]),
        ]);
    } else if (kind === "attendance") {
      const rows = await attendanceReport(edition.id);
      csv = toCsv(["Registration ID", "Name", "Email", "Mobile", "Organization", "Category", "Checked in", "Checked in at", "Method"],
        rows.map((r) => { const at = attendedOf(r.attendance); return [r.reference, r.participants.full_name, r.participants.email, r.participants.mobile, r.participants.organization, categoryLabel(r.details_snapshot, r.category), at ? "yes" : "no", at?.checked_in_at ?? "", at?.method ?? ""]; }));
    } else if (kind === "certificates") {
      const rows = await listCertificates(edition.id);
      csv = toCsv(["Certificate ID", "Registration ID", "Name", "Issued at", "Status", "Revoked reason"],
        rows.map((c) => [c.certificate_code, c.registrations.reference, c.registrations.participants.full_name, c.issued_at, c.revoked_at ? "revoked" : "valid", c.revoked_reason ?? ""]));
    } else return NextResponse.json({ error: "unknown_export" }, { status: 404 });
    await createAdminClient().from("audit_logs").insert({ actor_id: a.adminId, action: `export.${kind}`, entity_type: "edition", entity_id: edition.id, ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null });
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind}-${edition.code}.csv"`, "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof ForbiddenError ? "forbidden" : "unavailable" }, { status: e instanceof ForbiddenError ? 403 : 500 });
  }
}
