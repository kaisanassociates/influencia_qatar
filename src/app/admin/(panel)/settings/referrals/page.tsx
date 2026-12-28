import { requirePageAccess } from "@/lib/auth";
import { createReferralCode } from "@/modules/admin/actions";
import { referralCodes, resolveEdition } from "@/modules/admin/queries";
import { Badge, btn, Card, EditionSwitcher, field, Flash, PageTitle, Td, Th, type SP } from "@/components/admin/ui";

type ReferralRow = {
  id: string;
  code: string;
  offer_amount: number | string;
  max_uses: number;
  active: boolean;
  used_count: number;
};

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("payments.configure");
  const sp = await searchParams;
  const { edition, all } = await resolveEdition(sp.edition);
  if (!edition) return <p>No edition.</p>;
  const rows: ReferralRow[] = await referralCodes(edition.id);

  return (
    <>
      <PageTitle>Referral codes</PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <EditionSwitcher all={all} current={edition} base="/admin/settings/referrals" />
      <p className="mb-5 text-sm text-charcoal/70">
        Each code gives a fixed offer amount, can be redeemed up to its use limit, and can be used once per participant.
        A use is counted when registration is submitted. The offer uses the currency configured for this edition’s payment methods and cannot reduce a fee below zero.
      </p>
      <Card title="Create a referral code">
        <form action={createReferralCode} className="grid gap-4 sm:grid-cols-3">
          <input type="hidden" name="edition_id" value={edition.id} />
          <input type="hidden" name="editionCode" value={edition.code} />
          <label className="text-sm">Code
            <input name="code" required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9-]{2,31}"
              autoCapitalize="characters" className={`${field} mt-1`} placeholder="WELCOME27" />
          </label>
          <label className="text-sm">Offer amount
            <input name="offer_amount" type="number" required min="0.01" max="10000000" step="0.01" className={`${field} mt-1`} />
          </label>
          <label className="text-sm">Maximum uses
            <input name="max_uses" type="number" required min="1" max="1000000" step="1" className={`${field} mt-1`} />
          </label>
          <div className="sm:col-span-3"><button className={btn}>Create code</button></div>
        </form>
      </Card>
      <Card title="Codes for this edition" className="mt-6">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-charcoal/10"><tr><Th>Code</Th><Th>Offer</Th><Th>Uses</Th><Th>Status</Th></tr></thead>
            <tbody className="divide-y divide-charcoal/5">
              {rows.map((row) => (
                <tr key={row.id}>
                  <Td><strong>{row.code}</strong></Td>
                  <Td>{Number(row.offer_amount).toFixed(2)}</Td>
                  <Td>{row.used_count} / {row.max_uses}</Td>
                  <Td><Badge value={!row.active ? "inactive" : row.used_count >= row.max_uses ? "exhausted" : "active"} /></Td>
                </tr>
              ))}
              {rows.length === 0 && <tr><Td className="py-6 text-center text-charcoal/60">No referral codes created for this edition.</Td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
