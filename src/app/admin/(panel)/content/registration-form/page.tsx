import { btn, Card, field, Flash, PageTitle, type SP } from "@/components/admin/ui";
import { requirePageAccess } from "@/lib/auth";
import { adminRegistrationForm } from "@/modules/content/admin-queries";
import { saveRegistrationForm } from "@/modules/content/actions";
import { DEFAULT_REGISTRATION_FORM } from "@/modules/registration/form-config";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("content.manage");
  const [sp, config] = await Promise.all([searchParams, adminRegistrationForm()]);
  const editableFields = config.fields.filter((item) => item.key !== "referral_code");
  const referral = config.fields.find((item) => item.key === "referral_code")!;
  const defaults = new Map(DEFAULT_REGISTRATION_FORM.fields.map((item) => [item.key, item.label]));

  return (
    <>
      <PageTitle>Registration form</PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="mb-5 max-w-3xl text-sm text-charcoal/70">
        Edit labels, help text, and the order of the built-in fields. Required fields and the data collected remain fixed.
        Referral code stays after consent as the final input before registration submission and the payment step.
      </p>
      <form action={saveRegistrationForm} className="space-y-5">
        <Card title="Registration fields">
          <div className="grid gap-4 lg:grid-cols-2">
            {editableFields.map((item, index) => (
              <fieldset key={item.key} className="grid gap-3 rounded-xl border border-charcoal/10 p-4">
                <legend className="px-1 text-sm font-semibold">{defaults.get(item.key) ?? item.label}</legend>
                <label className="text-sm">Field label
                  <input name={`label_${item.key}`} defaultValue={item.label} maxLength={80} required className={`${field} mt-1`} />
                </label>
                <label className="text-sm">Help text (optional)
                  <input name={`hint_${item.key}`} defaultValue={item.hint} maxLength={160} className={`${field} mt-1`} />
                </label>
                <label className="text-sm">Display order
                  <input name={`order_${item.key}`} type="number" min={1} max={editableFields.length} step={1} defaultValue={index + 1} required className={`${field} mt-1`} />
                </label>
              </fieldset>
            ))}
          </div>
        </Card>
        <Card title="Referral code — always last">
          <p className="mb-4 text-sm text-charcoal/70">Participants see this field after consent, immediately before they submit registration.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">Field label
              <input name="label_referral_code" defaultValue={referral.label} maxLength={80} required className={`${field} mt-1`} />
            </label>
            <label className="text-sm">Help text (optional)
              <input name="hint_referral_code" defaultValue={referral.hint} maxLength={160} className={`${field} mt-1`} />
            </label>
          </div>
        </Card>
        <button type="submit" className={btn}>Save registration form</button>
      </form>
    </>
  );
}
