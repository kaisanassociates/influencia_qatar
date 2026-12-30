import Link from "next/link";
import { requirePageAccess } from "@/lib/auth";
import { adminEditions } from "@/modules/content/admin-queries";
import { createEdition } from "@/modules/content/actions";
import { saveEditionPublicSettings, setFeaturedEdition } from "@/modules/admin/actions";
import { btn, Badge, Card, field, Flash, PageTitle, when, type SP } from "@/components/admin/ui";

export default async function Page({ searchParams }: { searchParams: SP }) {
  await requirePageAccess("events.manage");
  const sp = await searchParams; const eds = (await adminEditions()) as { id: string; code: string; edition_number: number; title: string; status: string; is_featured: boolean; starts_at: string | null; capacity: number; registration_open: boolean; public_name: string; public_slug: string; public_order: number; public_active: boolean }[];
  return (
    <>
      <PageTitle>Edition control centre</PageTitle><Flash ok={sp.ok} err={sp.err} />
      <Card title="Editions">
        <p className="mb-3 text-sm text-charcoal/70">Enable several public events at once. Visitors can select an enabled event from the site header. Set an event to Upcoming or Active before making it the default.</p>
        <ul className="divide-y divide-charcoal/10">{eds.map((e) => (
          <li key={e.id} className="py-4 text-sm"><div className="flex flex-wrap items-center gap-3"><strong className="min-w-24">{e.code}</strong><span>{e.title}</span><Badge value={e.status} />
            {e.is_featured ? <span className="rounded-full bg-crimson/10 px-2 py-0.5 text-xs text-crimson">default event</span>
              : e.public_active && (e.status === "upcoming" || e.status === "active") ? <form action={setFeaturedEdition}>
                <input type="hidden" name="editionId" value={e.id} /><input type="hidden" name="code" value={e.code} />
                <button className="text-crimson underline">Make featured</button>
              </form> : <span className="text-charcoal/60">Set status to Upcoming or Active to feature</span>}
            <span className="text-charcoal/60">{when(e.starts_at)} · capacity {e.capacity} · registration {e.registration_open ? "open" : "closed"}</span>
            <Link className="ml-auto text-crimson underline" href={`/admin/settings/event?edition=${e.code}`}>Settings</Link><Link className="text-crimson underline" href={`/admin/settings/payments?edition=${e.code}`}>Payments</Link></div>
            <details className="mt-3 rounded-xl border border-charcoal/10 p-3"><summary className="cursor-pointer font-medium">Public site settings</summary>
              <form action={saveEditionPublicSettings} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="editionId" value={e.id} /><input type="hidden" name="code" value={e.code} />
                <label className="text-sm">Display name<input name="public_name" required defaultValue={e.public_name} className={`${field} mt-1`} /></label>
                <label className="text-sm">Web address<input name="public_slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={e.public_slug} className={`${field} mt-1`} /><span className="mt-1 block text-xs text-charcoal/60">/{e.public_slug}</span></label>
                <label className="text-sm">Display order<input name="public_order" type="number" defaultValue={e.public_order} className={`${field} mt-1`} /></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="public_active" defaultChecked={e.public_active} /> Show in the public event dropdown</label>
                <div className="sm:col-span-2"><button className={btn}>Save public settings</button></div>
              </form>
              <Link className="mt-3 inline-block text-crimson underline" href={`/admin/settings/edition-site?edition=${encodeURIComponent(e.code)}`}>Edit this event’s appearance</Link>
            </details>
          </li>))}</ul>
      </Card>
      <Card title="Create a new edition" className="mt-6">
        <p className="mb-3 text-sm text-charcoal/70">Creates a draft edition (registration closed) with its own capacity, payment settings, registrations, galleries and certificates. Open it from Event settings when ready.</p>
        <form action={createEdition} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Title<input name="title" required placeholder="Influencia – Edition 4" className={`${field} mt-1`} /></label>
          <label className="text-sm">Subtitle<input name="subtitle" className={`${field} mt-1`} /></label>
          <label className="text-sm">Starts (IST)<input name="starts_at" type="datetime-local" className={`${field} mt-1`} /></label>
          <label className="text-sm">Capacity<input name="capacity" type="number" min={0} defaultValue={200} className={`${field} mt-1`} /></label>
          <label className="text-sm">Venue<input name="venue_name" className={`${field} mt-1`} /></label>
          <label className="text-sm">City<input name="venue_city" className={`${field} mt-1`} /></label>
          <label className="text-sm">Copy public content from (optional)<select name="copy_from_edition_id" defaultValue="" className={`${field} mt-1`}>
            <option value="">Start with default content</option>{eds.map((source) => <option key={source.id} value={source.id}>{source.code} · {source.public_name}</option>)}
          </select><span className="mt-1 block text-xs text-charcoal/60">Copies theme, registration form, home sections, videos, testimonials and gallery. Registrations and payment settings stay separate.</span></label>
          <div className="sm:col-span-2"><button className={btn}>Create edition</button></div></form></Card>
    </>
  );
}
