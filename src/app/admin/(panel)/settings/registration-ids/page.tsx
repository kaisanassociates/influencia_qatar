import { requirePageAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveRegistrationReferenceSettings } from "@/modules/admin/actions";
import { registrationReferenceSettingsSchema } from "@/modules/admin/schemas";
import { listEditions } from "@/modules/admin/queries";
import { btn, Card, field, Flash, PageTitle, type SP } from "@/components/admin/ui";

const DEFAULT_SETTINGS = { prefix: "IRGQA27", digits: 3 };

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("settings.manage");
  const sp = await searchParams;
  const editions = await listEditions();
  const edition = editions.find((item) => item.code === sp.edition)
    ?? editions.find((item) => item.is_featured)
    ?? editions[0];
  if (!edition) {
    return <><PageTitle>Registration ID format</PageTitle><Flash ok={sp.ok} err={sp.err} /><Card title="No editions"><p className="text-sm">Create an edition before configuring its registration ID format.</p></Card></>;
  }
  const client = createAdminClient();
  const [{ data, error }, { data: legacy, error: legacyError }] = await Promise.all([
    client.from("registration_reference_settings").select("prefix,digits").eq("edition_id", edition.id).maybeSingle(),
    client.from("site_settings").select("value").eq("key", "registration_reference").maybeSingle(),
  ]);
  if (error) throw error;
  if (legacyError) throw legacyError;
  const stored = (data ?? legacy?.value ?? DEFAULT_SETTINGS) as { prefix?: unknown; digits?: unknown };
  const settings = registrationReferenceSettingsSchema.parse({
    edition_id: edition.id,
    edition_code: edition.code,
    prefix: stored.prefix ?? DEFAULT_SETTINGS.prefix,
    digits: stored.digits ?? DEFAULT_SETTINGS.digits,
  });
  const example = `${settings.prefix}${"1".padStart(settings.digits, "0")}`;

  return (
    <>
      <PageTitle>Registration ID format</PageTitle><Flash ok={sp.ok} err={sp.err} />
      <Card title="Choose edition">
        <form method="get" action="/admin/settings/registration-ids" className="flex flex-wrap items-end gap-3">
          <label className="min-w-64 flex-1 text-sm">Edition
            <select name="edition" defaultValue={edition.code} className={`${field} mt-1`}>
              {editions.map((item) => <option key={item.id} value={item.code}>{item.code} · {item.title}</option>)}
            </select>
          </label>
          <button className={btn}>Load format</button>
        </form>
      </Card>
      <Card title={`${edition.code} · ${edition.title} registration ID`} className="mt-6">
        <p className="mb-4 text-sm text-charcoal/70">Set this edition’s prefix and minimum digit count. Existing IDs do not change. IDs remain unique across all editions; editions sharing a prefix share its number sequence.</p>
        <form action={saveRegistrationReferenceSettings} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="edition_id" value={edition.id} />
          <input type="hidden" name="edition_code" value={edition.code} />
          <label className="text-sm">Prefix
            <input name="prefix" required minLength={2} maxLength={24} defaultValue={settings.prefix} placeholder="IRGQA27" className={`${field} mt-1`} />
          </label>
          <label className="text-sm">Number of digits (1-9)
            <input name="digits" type="number" required min={1} max={9} step={1} defaultValue={settings.digits} className={`${field} mt-1`} />
          </label>
          <p className="text-sm text-charcoal/70 sm:col-span-2">Example format: <code className="rounded bg-warm px-1.5 py-0.5">{example}</code>. New IDs use the lowest available number for this prefix.</p>
          <div className="sm:col-span-2"><button className={btn}>Save format for {edition.code}</button></div>
        </form>
      </Card>
    </>
  );
}
