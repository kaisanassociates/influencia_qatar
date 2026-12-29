import { requirePageAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveRegistrationReferenceSettings } from "@/modules/admin/actions";
import { registrationReferenceSettingsSchema } from "@/modules/admin/schemas";
import { btn, Card, field, Flash, PageTitle, type SP } from "@/components/admin/ui";

const DEFAULT_SETTINGS = { prefix: "IRGQA27", digits: 3 };

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("settings.manage");
  const sp = await searchParams;
  const { data, error } = await createAdminClient().from("site_settings")
    .select("value").eq("key", "registration_reference").maybeSingle();
  if (error) throw error;
  const stored = (data?.value ?? DEFAULT_SETTINGS) as { prefix?: unknown; digits?: unknown };
  const settings = registrationReferenceSettingsSchema.parse({
    prefix: stored.prefix ?? DEFAULT_SETTINGS.prefix,
    digits: stored.digits ?? DEFAULT_SETTINGS.digits,
  });
  const example = `${settings.prefix}${"1".padStart(settings.digits, "0")}`;

  return (
    <>
      <PageTitle>Registration ID format</PageTitle><Flash ok={sp.ok} err={sp.err} />
      <Card title="Registration ID pattern">
        <p className="mb-4 text-sm text-charcoal/70">Set the fixed prefix and the minimum number of digits for the automatically increasing registration number. Existing IDs do not change, and the sequence continues when you update the format.</p>
        <form action={saveRegistrationReferenceSettings} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">Prefix
            <input name="prefix" required minLength={2} maxLength={24} defaultValue={settings.prefix} placeholder="IRGQA27" className={`${field} mt-1`} />
          </label>
          <label className="text-sm">Number of digits (1-9)
            <input name="digits" type="number" required min={1} max={9} step={1} defaultValue={settings.digits} className={`${field} mt-1`} />
          </label>
          <p className="text-sm text-charcoal/70 sm:col-span-2">Example format: <code className="rounded bg-warm px-1.5 py-0.5">{example}</code>. The actual number continues from the current sequence.</p>
          <div className="sm:col-span-2"><button className={btn}>Save registration ID format</button></div>
        </form>
      </Card>
    </>
  );
}
