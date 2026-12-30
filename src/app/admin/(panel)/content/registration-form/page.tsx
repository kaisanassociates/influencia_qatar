import { EditionSwitcher, Flash, PageTitle, type SP } from "@/components/admin/ui";
import { RegistrationFormEditor } from "@/components/admin/RegistrationFormEditor";
import { requirePageAccess } from "@/lib/auth";
import { adminEditionSiteConfig, adminRegistrationForm } from "@/modules/content/admin-queries";
import { resolveEdition } from "@/modules/admin/queries";
import { parseRegistrationFormConfig } from "@/modules/registration/form-config";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("content.manage");
  const sp = await searchParams;
  const { edition, all } = await resolveEdition(sp.edition);
  if (!edition) return <p>No edition.</p>;
  const [record, fallback] = await Promise.all([adminEditionSiteConfig(edition.id), adminRegistrationForm()]);
  const saved = (record.edition.site_config as Record<string, unknown>).registration_form;
  const config = saved ? parseRegistrationFormConfig(saved) : fallback;

  return (
    <>
      <PageTitle>Registration form · {edition.code}</PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <EditionSwitcher all={all} current={edition} base="/admin/content/registration-form" />
      <p className="mb-5 max-w-3xl text-sm text-charcoal/70">
        Add, remove, reorder, and edit questions and choices. Full name stays required, and at least one of email or mobile must remain required so participants can access payment and registration status.
      </p>
      <RegistrationFormEditor initialConfig={config} editionCode={edition.code} />
    </>
  );
}
