import Link from "next/link";
import { requirePageAccess } from "@/lib/auth";
import { advanceReceiptQueue, paymentQueue, resolveEdition } from "@/modules/admin/queries";
import { Badge, btnGhost, Card, EditionSwitcher, money, PageTitle, Td, Th, when, type SP } from "@/components/admin/ui";

const FILTERS = [["", "All payments"], ["needs_review", "Needs review"], ["verified", "Verified"], ["rejected", "Rejected"], ["pending", "Pending"], ["refunded", "Refunded"], ["partially_refunded", "Part-refunded"]];

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { edition, all } = await resolveEdition(sp.edition);
  await requirePageAccess("payments.read", edition?.id);
  if (!edition) return <p>No edition.</p>;
  const [rows, advances] = await Promise.all([paymentQueue(edition.id, sp.status), advanceReceiptQueue(edition.id)]);
  return (
    <>
      <PageTitle actions={<a className={btnGhost} href={`/admin/export/payments?edition=${edition.code}`}>Export CSV</a>}>Payments</PageTitle>
      <EditionSwitcher all={all} current={edition} base="/admin/payments" />
      <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2 text-sm">{FILTERS.map(([v, l]) => <Link key={v} href={`/admin/payments?edition=${edition.code}${v ? `&status=${v}` : ""}`} className={`rounded-full border px-3 py-1 ${(sp.status ?? "") === v ? "border-crimson bg-crimson text-white" : "border-charcoal/20 bg-white"}`}>{l}</Link>)}</nav>
      <Card title="Payment records"><div className="overflow-x-auto">
        <table className="w-full text-sm"><thead className="border-b border-charcoal/10"><tr><Th>Participant</Th><Th>Method</Th><Th>Amount</Th><Th>Txn ref</Th><Th>Status</Th><Th>Created</Th></tr></thead>
          <tbody className="divide-y divide-charcoal/5">{rows.map((r) => <tr key={r.id} className="hover:bg-warm">
            <Td><Link className="font-medium text-crimson underline" href={`/admin/participants/${r.registrations.id}`}>{r.registrations.participants.full_name}</Link><div className="text-xs text-charcoal/60">{r.registrations.reference}</div></Td>
            <Td>{r.method_code}</Td><Td>{money(Number(r.amount), r.currency)}</Td><Td>{r.transaction_ref ?? "—"}</Td><Td><Badge value={r.status} /></Td><Td>{when(r.created_at)}</Td></tr>)}
            {rows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-charcoal/60">No payment records for this edition and filter.</td></tr>}</tbody></table>
      </div></Card>
      <Card title="Manual advance receipts" className="mt-6">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="border-b border-charcoal/10"><tr><Th>Participant</Th><Th>Amount</Th><Th>Transaction ref</Th><Th>Note</Th><Th>Received</Th></tr></thead>
          <tbody className="divide-y divide-charcoal/5">{advances.map((receipt) => <tr key={receipt.id} className="hover:bg-warm">
            <Td><Link className="font-medium text-crimson underline" href={`/admin/participants/${receipt.registrations.id}`}>{receipt.registrations.participants.full_name}</Link><div className="text-xs text-charcoal/60">{receipt.registrations.reference}</div></Td>
            <Td>{money(Number(receipt.amount), receipt.currency)}</Td><Td>{receipt.transaction_ref ?? "—"}</Td><Td>{receipt.note ?? "—"}</Td><Td>{when(receipt.created_at)}</Td>
          </tr>)}
            {advances.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-charcoal/60">No manual advance receipts for this edition.</td></tr>}</tbody>
        </table></div>
      </Card>
    </>
  );
}
