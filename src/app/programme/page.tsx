import type { Metadata } from "next";
import { CmsPage } from "@/components/public/CmsPage";
import { getActiveEdition } from "@/modules/events/active-edition";
import { getProgramme } from "@/modules/content/queries";

export const metadata: Metadata = { title: "Programme · Influencia" };

export default async function Page() {
  const [edition, sessions] = await Promise.all([getActiveEdition(), getProgramme()]);
  return (
    <CmsPage slug="programme" title="Programme" eyebrow={edition.editionLabel}>
      <p><strong>{edition.tagline}</strong></p>
      <p className="mt-4">{edition.duration} · {edition.weekday}, {edition.dateLabel} · {edition.venue}, {edition.city}</p>
      {sessions ? (
        <ol className="mt-8 divide-y divide-charcoal/10 rounded-2xl border border-charcoal/10 bg-white">
          {sessions.map((s, i) => (
            <li key={i} className="grid gap-1 p-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
              <p className="font-semibold text-crimson">{s.time || "—"}</p>
              <div><h2 className="font-serif text-xl">{s.title}</h2>
                {s.speaker && <p className="text-sm text-charcoal/70">{s.speaker}</p>}
                {s.description && <p className="mt-1 text-base text-charcoal/80">{s.description}</p>}</div>
            </li>))}
        </ol>
      ) : <p className="mt-4 opacity-80">The detailed session schedule will be published by the organizer.</p>}
    </CmsPage>
  );
}
