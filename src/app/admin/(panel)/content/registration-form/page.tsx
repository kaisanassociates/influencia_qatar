import { Flash, PageTitle, type SP } from "@/components/admin/ui";
import { RegistrationFormEditor } from "@/components/admin/RegistrationFormEditor";
import { requirePageAccess } from "@/lib/auth";
import { adminRegistrationForm } from "@/modules/content/admin-queries";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("content.manage");
  const [sp, config] = await Promise.all([searchParams, adminRegistrationForm()]);

  return (
    <>
      <PageTitle>Registration form</PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <p className="mb-5 max-w-3xl text-sm text-charcoal/70">
        Add, remove, reorder, and edit questions and choices. Full name stays required, and at least one of email or mobile must remain required so participants can access payment and registration status.
      </p>
      <RegistrationFormEditor initialConfig={config} />
    </>
  );
}
