import { requirePageAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveProgramme } from "@/modules/content/actions";
import { MAX_SESSIONS, type Session } from "@/modules/events/programme";
import { btn, Card, EditionSwitcher, field, Flash, PageTitle, type SP } from "@/components/admin/ui";
import { resolveEdition } from "@/modules/admin/queries";
import { adminEditionSiteConfig } from "@/modules/content/admin-queries";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("content.manage");
  const sp = await searchParams;
  const { edition, all } = await resolveEdition(sp.edition);
  if (!edition) return <p>No edition.</p>;
  const record = await adminEditionSiteConfig(edition.id);
  const value = (record.edition.site_config as Record<string, unknown>).programme as { items?: Session[] } | undefined;
  const { data } = await createAdminClient().from("site_settings").select("value").eq("key", "programme").maybeSingle();
  const stored = value?.items ?? ((data?.value as { items?: Session[] } | undefined)?.items ?? []);
  const rows: Session[] = Array.from({ length: MAX_SESSIONS }, (_, i) => stored[i] ?? { time: "", title: "", description: "", speaker: "" });
  return (
    <>
      <PageTitle>Programme schedule · {edition.code}</PageTitle><Flash ok={sp.ok} err={sp.err} />
      <EditionSwitcher all={all} current={edition} base="/admin/content/programme" />
      <Card>
        <p className="mb-3 text-sm text-charcoal/70">Sessions appear on the public Programme page in the order entered. A session needs a title; leave unused rows blank. Only publish times and speakers that are confirmed.</p>
        <form action={saveProgramme} className="space-y-4">
          <input type="hidden" name="editionCode" value={edition.code} />
          {rows.map((r, i) => (
            <fieldset key={i} className="grid gap-3 rounded-xl border border-charcoal/10 p-3 sm:grid-cols-2">
              <legend className="px-1 text-xs uppercase tracking-widest text-charcoal/60">Session {i + 1}</legend>
              <label className="text-sm">Time (e.g. 10:00 AM – 11:30 AM)<input name={`time_${i}`} defaultValue={r.time} maxLength={40} className={`${field} mt-1`} /></label>
              <label className="text-sm">Title<input name={`title_${i}`} defaultValue={r.title} maxLength={120} className={`${field} mt-1`} /></label>
              <label className="text-sm">Speaker (optional)<input name={`speaker_${i}`} defaultValue={r.speaker} maxLength={80} className={`${field} mt-1`} /></label>
              <label className="text-sm">Description (optional)<input name={`description_${i}`} defaultValue={r.description} maxLength={500} className={`${field} mt-1`} /></label>
            </fieldset>))}
          <button className={btn}>Save programme</button>
        </form>
      </Card>
    </>
  );
}
