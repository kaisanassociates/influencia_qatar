import { redirect } from "next/navigation";
import { enforceMfa, getAdmin } from "@/lib/auth";
import { dashboard, resolveEdition } from "@/modules/admin/queries";
import { can } from "@/lib/rbac";
import { Card, EditionSwitcher, Flash, PageTitle, Stat, type SP, money } from "@/components/admin/ui";
import { loadReadiness } from "@/modules/admin/readiness";
import { adminRegistrationForm } from "@/modules/content/admin-queries";

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const a = await getAdmin();
  if (!a) redirect("/admin/login");
  enforceMfa(a);
  const { edition, all } = await resolveEdition(sp.edition);
  if (!edition) return <p>No edition exists yet. Create one in the database (see README).</p>;
  const finance = can(a.role, "payments.read");
  const registrations = can(a.role, "reports.registration");
  const [d, formConfig, readiness] = await Promise.all([
    dashboard(edition, finance, registrations),
    registrations ? adminRegistrationForm() : Promise.resolve(null),
    a.role === "super_admin" ? loadReadiness(edition.id) : Promise.resolve(null),
  ]);
  const categoryLabels = new Map((formConfig?.fields.find((item) => item.key === "category")?.options ?? []).map((item) => [item.value, item.label]));
  const label = (v: string) => v === "unassigned" ? "Uncategorized" : categoryLabels.get(v) ?? v;
  const max = Math.max(1, ...Object.values(d.reg.byCategory));
  return (
    <>
      <PageTitle>Dashboard</PageTitle>
      {sp.denied && <Flash err="You don’t have access to that page." />}
      <EditionSwitcher all={all} current={edition} base="/admin" />
      {readiness && (
        <Card title="Launch readiness" className="mb-6">
          <ul className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {readiness.checks.map((c) => (
              <li key={c.key} className="flex items-start gap-2">
                <span aria-hidden className={c.ok ? "text-green-700" : c.blocker ? "text-crimson" : "text-amber-600"}>{c.ok ? "✔" : c.blocker ? "✖" : "●"}</span>
                <span><span className="sr-only">{c.ok ? "Done: " : c.blocker ? "Blocker: " : "To do: "}</span>{c.label}{!c.ok && <span className="block text-xs text-charcoal/60">{c.hint}</span>}</span>
              </li>))}
          </ul>
        </Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {registrations && <>
          <Stat label="Registrations" value={d.reg.total} />
          <Stat label="Confirmed" value={d.reg.confirmed} hint={`Capacity ${edition.capacity}`} />
          <Stat label="Pending" value={d.reg.pending} hint="Applications awaiting a decision" />
          <Stat label="Seats held" value={d.reg.held} hint="Advance received; balance may remain" />
          <Stat label="Available seats" value={d.reg.availableSeats} />
          <Stat label="Checked in" value={d.reg.checkedIn} hint={`${d.reg.attendanceRate}% of confirmed`} />
          <Stat label="Waitlisted" value={d.reg.byStatus.waitlisted ?? 0} />
        </>}
        {finance && <Stat label="Awaiting verification" value={d.pay.awaitingVerification} />}
        {finance && <Stat label="Verified collection (net)" value={Object.keys(d.pay.net).length ? Object.entries(d.pay.net).map(([c, v]) => money(v, c)).join(" · ") : "₹0"} hint="After recorded refunds" />}
      </div>
      {registrations && <Card title="Participant categories" className="mt-6">
        {Object.keys(d.reg.byCategory).length === 0 ? <p className="text-sm text-charcoal/60">No registrations yet.</p> :
          <ul className="space-y-2">{Object.entries(d.reg.byCategory).sort((x, y) => y[1] - x[1]).map(([k, v]) => (
            <li key={k} className="grid grid-cols-[11rem_1fr_2.5rem] items-center gap-3 text-sm"><span>{label(k)}</span>
              <span className="h-3 rounded-full bg-crimson/10"><span className="block h-3 rounded-full bg-crimson" style={{ width: `${(v / max) * 100}%` }} /></span><span className="text-right">{v}</span></li>))}</ul>}
      </Card>}
    </>
  );
}
