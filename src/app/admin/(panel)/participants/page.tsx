import Link from "next/link";
import { requirePageAccess } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { latestPayment, listRegistrations, PAGE_SIZE, resolveEdition } from "@/modules/admin/queries";
import { adminRegistrationCategories, adminRegistrationForm } from "@/modules/content/admin-queries";
import { Badge, btn, btnGhost, EditionSwitcher, field, PageTitle, Td, Th, type SP } from "@/components/admin/ui";
import { retryPurgedProofCleanup } from "@/modules/admin/actions";

const STATUSES = ["submitted", "payment_pending", "proof_submitted", "under_verification", "confirmed", "rejected", "cancelled", "waitlisted"];

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { edition, all } = await resolveEdition(sp.edition);
  const a = await requirePageAccess(["participants.read", "payments.read"], edition?.id);
  const cleanup = can(a.role, "participants.delete")
    ? await createAdminClient().from("participant_purge_storage_cleanup").select("id", { count: "exact", head: true })
    : { count: 0, error: null };
  if (cleanup.error) throw cleanup.error;
  if (!edition) return <>
    {can(a.role, "participants.delete") && (cleanup.count ?? 0) > 0 && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <span>{cleanup.count} payment-proof file{cleanup.count === 1 ? "" : "s"} from deleted participants still need storage cleanup.</span>
      <form action={retryPurgedProofCleanup}><button className={btn}>Retry file cleanup</button></form>
    </div>}
    <p>No edition.</p>
  </>;
  const page = Math.max(1, Number(sp.page) || 1);
  const canReadParticipant = can(a.role, "participants.read");
  const [{ rows, total }, formConfig, existingCategories] = await Promise.all([
    listRegistrations(edition.id, { q: sp.q, status: sp.status, category: sp.category, page }, true, canReadParticipant),
    adminRegistrationForm(),
    adminRegistrationCategories(edition.id),
  ]);
  const categoryOptions = formConfig.fields.find((item) => item.key === "category")?.options ?? [];
  const categories = new Map(categoryOptions.map((item) => [item.value, item.label]));
  for (const value of existingCategories) if (!categories.has(value)) categories.set(value, value);
  if (sp.category && !categories.has(sp.category)) categories.set(sp.category, sp.category);
  const rowCategoryLabel = (row: (typeof rows)[number]) => {
    if (!row.category) return "—";
    const rawFields = row.details_snapshot?.form_snapshot;
    const categoryField = Array.isArray(rawFields) ? rawFields.find((item: unknown) => typeof item === "object" && item !== null && "key" in item && item.key === "category") : null;
    if (typeof categoryField === "object" && categoryField !== null && "options" in categoryField && Array.isArray(categoryField.options)) {
      const option = categoryField.options.find((item: unknown) => typeof item === "object" && item !== null && "value" in item && item.value === row.category);
      if (typeof option === "object" && option !== null && "label" in option && typeof option.label === "string") return option.label;
    }
    return categories.get(row.category) ?? row.category;
  };
  const qs = (o: Record<string, string | number | undefined>) => { const p = new URLSearchParams(); const m = { edition: edition.code, q: sp.q, status: sp.status, category: sp.category, ...o }; for (const [k, v] of Object.entries(m)) if (v) p.set(k, String(v)); return `?${p}`; };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <>
      <PageTitle actions={canReadParticipant ? <div className="flex flex-wrap gap-2">
        <a className={btnGhost} href={`/admin/export/registrations${qs({ page: undefined })}`}>Export CSV</a>
        <a className={btnGhost} href={`/admin/export/epasses?edition=${encodeURIComponent(edition.code)}`}>Export e-passes (ZIP)</a>
      </div> : undefined}>Participants</PageTitle>
      {can(a.role, "participants.delete") && (cleanup.count ?? 0) > 0 && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <span>{cleanup.count} payment-proof file{cleanup.count === 1 ? "" : "s"} from deleted participants still need storage cleanup.</span>
        <form action={retryPurgedProofCleanup}><button className={btn}>Retry file cleanup</button></form>
      </div>}
      <EditionSwitcher all={all} current={edition} base="/admin/participants" />
      <form className="mb-5 grid gap-3 sm:grid-cols-[1fr_11rem_13rem_auto]">
        <input type="hidden" name="edition" value={edition.code} />
        <input name="q" defaultValue={sp.q} placeholder={canReadParticipant ? "Search name, email, mobile, organization" : "Search registration ID"} aria-label="Search" className={field} />
        <select name="status" defaultValue={sp.status ?? ""} aria-label="Status" className={field}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}</select>
        <select name="category" defaultValue={sp.category ?? ""} aria-label="Category" className={field}><option value="">All categories</option>{[...categories].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button className={btn}>Filter</button>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-charcoal/10 bg-white">
        <table className="w-full text-sm"><thead className="border-b border-charcoal/10"><tr><Th>Registration ID</Th><Th>Name</Th>{canReadParticipant && <Th>Contact</Th>}<Th>Category</Th><Th>Registration</Th><Th>Payment</Th></tr></thead>
          <tbody className="divide-y divide-charcoal/5">
            {rows.map((r) => (<tr key={r.id} className="hover:bg-warm">
              <Td><Link className="font-medium text-crimson underline" href={`/admin/participants/${r.id}`}>{r.reference}</Link></Td>
              <Td>{r.participants.full_name}{canReadParticipant && <div className="text-xs text-charcoal/60">{r.participants.organization}</div>}</Td>
              {canReadParticipant && <Td><div>{r.participants.email ?? "—"}</div><div className="text-xs text-charcoal/60">{r.participants.mobile ?? "—"}</div></Td>}
              <Td>{rowCategoryLabel(r)}</Td>
              <Td><Badge value={r.status} /></Td><Td><Badge value={latestPayment(r)?.status} /></Td></tr>))}
            {rows.length === 0 && <tr><td colSpan={canReadParticipant ? 6 : 5} className="px-3 py-8 text-center text-charcoal/60">No registrations match.</td></tr>}
          </tbody></table>
      </div>
      <p className="mt-4 flex items-center gap-4 text-sm">{total} result{total === 1 ? "" : "s"} · page {page} of {pages}
        {page > 1 && <Link className="text-crimson underline" href={qs({ page: page - 1 })}>Previous</Link>}
        {page < pages && <Link className="text-crimson underline" href={qs({ page: page + 1 })}>Next</Link>}</p>
    </>
  );
}
