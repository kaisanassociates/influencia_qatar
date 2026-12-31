import Link from "next/link";
import { requirePageAccess } from "@/lib/auth";
import { adminEditionSiteConfig } from "@/modules/content/admin-queries";
import { resolveEdition } from "@/modules/admin/queries";
import { saveEditionSiteConfig } from "@/modules/admin/actions";
import { UploadField } from "@/components/admin/UploadField";
import { btn, Card, EditionSwitcher, field, Flash, PageTitle, type SP } from "@/components/admin/ui";
import type { EditionSiteConfig } from "@/modules/events/edition-model";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("events.manage");
  const sp = await searchParams;
  const { edition, all } = await resolveEdition(sp.edition);
  if (!edition) return <p>No edition.</p>;
  const record = await adminEditionSiteConfig(edition.id);
  const config = (record.draft ?? record.edition.site_config) as EditionSiteConfig;
  const brand = config.branding ?? {};
  const theme = config.theme;
  const pattern = config.pattern;
  return (
    <>
      <PageTitle actions={<Link href="/admin/settings/editions" className="text-sm text-crimson underline">All editions</Link>}>Edition appearance</PageTitle>
      <Flash ok={sp.ok} err={sp.err} />
      <EditionSwitcher all={all} current={edition} base="/admin/settings/edition-site" />
      <p className="mb-4 text-sm text-charcoal/70">Edit colors, decorative pattern and event images for this edition only. Save a draft to keep the current public site unchanged, or publish to apply these appearance settings.</p>
      <Card title={`${record.edition.code} · ${record.edition.title}${record.draft ? " · draft loaded" : ""}`}>
        <form action={saveEditionSiteConfig} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="editionId" value={record.edition.id} />
          <input type="hidden" name="code" value={record.edition.code} />
          <fieldset className="grid gap-3 rounded-xl border border-charcoal/10 p-3 sm:col-span-2 sm:grid-cols-4">
            <legend className="px-1 text-sm font-semibold">Theme colors</legend>
            {([
              ["primary", "Primary"], ["secondary", "Secondary"], ["deep", "Deep background"], ["surface", "Surface"],
              ["text", "Text"], ["accent", "Accent"], ["gradient_start", "Gradient start"], ["gradient_end", "Gradient end"],
            ] as const).map(([key, label]) => <label key={key} className="text-sm">{label}
              <input name={key} type="color" defaultValue={theme[key]} className="mt-1 block h-11 w-full rounded-lg border border-charcoal/15 bg-white p-1" />
            </label>)}
          </fieldset>
          <label className="text-sm">Pattern<select name="pattern_type" defaultValue={pattern.type} className={`${field} mt-1`}>
            <option value="none">None</option><option value="dots">Dots</option><option value="waves">Waves</option><option value="grid">Grid</option><option value="flag-edge">Flag edge</option>
          </select></label>
          <label className="text-sm">Pattern size<input name="pattern_size" type="number" min={8} max={120} defaultValue={pattern.size} className={`${field} mt-1`} /></label>
          <label className="text-sm">Pattern color<input name="pattern_color" type="color" defaultValue={pattern.color} className="mt-1 block h-11 w-full rounded-lg border border-charcoal/15 bg-white p-1" /></label>
          <div className="rounded-xl border border-charcoal/10 p-3" style={{ backgroundColor: theme.surface }}>
            <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: theme.primary }}>Preview</p>
            <p className="mt-2 font-serif text-xl" style={{ color: theme.text }}>{record.edition.title}</p>
            <span className="mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ backgroundColor: theme.primary }}>Reserve Your Seat</span>
          </div>
          <UploadField name="logo_path" folder="branding" label="Event logo (optional)" initial={brand.logo_path} />
          <label className="text-sm">Logo description<input name="logo_alt" defaultValue={brand.logo_alt ?? ""} className={`${field} mt-1`} /></label>
          <UploadField name="speaker_path" folder="branding" label="Speaker portrait (optional)" initial={brand.speaker_path} />
          <label className="text-sm">Portrait description<input name="speaker_alt" defaultValue={brand.speaker_alt ?? ""} className={`${field} mt-1`} /></label>
          <label className="text-sm">Portrait style<select name="speaker_style" defaultValue={brand.speaker_style ?? "cutout"} className={`${field} mt-1`}><option value="cutout">Cut-out</option><option value="circle">Circle</option></select></label>
          <UploadField name="flag_path" folder="branding" label="Flag or ribbon image (optional)" initial={brand.flag_path} />
          <UploadField name="skyline_path" folder="branding" label="Skyline image (optional)" initial={brand.skyline_path} />
          <UploadField name="brochure_path" kind="brochure" folder="editions" label="Edition brochure PDF (optional)" initial={config.brochure_path} />
          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <button className={btn} name="publish" value="false">Save draft</button>
            <button className={btn} name="publish" value="true">Publish appearance</button>
          </div>
        </form>
      </Card>
    </>
  );
}
