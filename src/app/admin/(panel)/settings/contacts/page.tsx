import { requirePageAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveContacts, saveDisplaySettings } from "@/modules/content/actions";
import { MAX_CONTACTS } from "@/modules/events/contacts";
import { btn, Card, EditionSwitcher, field, Flash, PageTitle, type SP } from "@/components/admin/ui";
import { resolveEdition } from "@/modules/admin/queries";
import { adminEditionSiteConfig } from "@/modules/content/admin-queries";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("settings.manage");
  const sp = await searchParams;
  const { edition, all } = await resolveEdition(sp.edition);
  if (!edition) return <p>No edition.</p>;
  const record = await adminEditionSiteConfig(edition.id);
  const config = record.edition.site_config as Record<string, unknown>;
  const { data } = await createAdminClient().from("site_settings").select("key,value").in("key", ["contacts", "display"]);
  const get = (k: string) => (data ?? []).find((r: { key: string }) => r.key === k)?.value as Record<string, unknown> | undefined;
  const stored = (((config.contacts as { items?: { name: string; phone: string; enabled?: boolean }[] } | undefined)?.items ?? get("contacts")?.items) as { name: string; phone: string; enabled?: boolean }[] | undefined) ?? [];
  const rows = Array.from({ length: MAX_CONTACTS }, (_, i) => stored[i] ?? { name: "", phone: "", enabled: true });
  const showSeats = ((config.display as { show_seats_remaining?: boolean } | undefined)?.show_seats_remaining ?? get("display")?.show_seats_remaining) === true;
  return (
    <>
      <PageTitle>Contacts &amp; display · {edition.code}</PageTitle><Flash ok={sp.ok} err={sp.err} />
      <EditionSwitcher all={all} current={edition} base="/admin/settings/contacts" />
      <Card title="Contact people (footer, Contact page, WhatsApp links)">
        <p className="mb-3 text-sm text-charcoal/70">The first enabled person is the “office” used for registration WhatsApp links. Phone numbers are validated; use 10-digit Indian numbers or +country-code. If every row is blank the built-in list is used.</p>
        <form action={saveContacts} className="space-y-3">
          <input type="hidden" name="editionCode" value={edition.code} />
          {rows.map((r, i) => (
            <div key={i} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <label className="text-sm">Name<input name={`name_${i}`} defaultValue={r.name} maxLength={60} className={`${field} mt-1`} /></label>
              <label className="text-sm">Phone<input name={`phone_${i}`} defaultValue={r.phone} inputMode="tel" className={`${field} mt-1`} /></label>
              <label className="flex items-center gap-2 pb-3 text-sm"><input type="checkbox" name={`enabled_${i}`} defaultChecked={r.enabled !== false} /> Show</label>
            </div>))}
          <button className={btn}>Save contacts</button>
        </form>
      </Card>
      <Card title="Public display" className="mt-6">
        <form action={saveDisplaySettings} className="space-y-3">
          <input type="hidden" name="editionCode" value={edition.code} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="show_seats_remaining" defaultChecked={showSeats} /> Show “seats remaining” on the Register page (urgency message appears under 20%)</label>
          <button className={btn}>Save display options</button>
        </form>
      </Card>
    </>
  );
}
