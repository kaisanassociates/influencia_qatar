import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { EmptyState } from "@/components/public/Section";
import { getPublicEditions } from "@/modules/content/queries";
import { mediaUrl } from "@/modules/content/media";
import { EditionStatus } from "@/components/public/EditionStatus";

export const metadata: Metadata = { title: "Previous Editions · Influencia" };

async function List() {
  const eds = (await getPublicEditions()).sort((a, b) => b.edition_number - a.edition_number);
  if (!eds.length) return <EmptyState>Editions will be listed here.</EmptyState>;
  return <ul className="space-y-6">{eds.map((e) => {
    const brochureUrl = mediaUrl(e.brochure_path);
    return (
      <li key={e.id} id={e.code} className="rounded-2xl border border-charcoal/10 bg-white p-6">
        <EditionStatus status={e.status} startsAt={e.starts_at} endsAt={e.ends_at} />
        <h2 className="mt-1 font-serif text-2xl">{e.title}</h2>
        {e.subtitle && <p className="text-charcoal/70">{e.subtitle}</p>}
        <p className="mt-2 text-sm text-charcoal/70">{e.starts_at ? new Date(e.starts_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }) : "Date to be announced"}{e.venue_name ? ` · ${e.venue_name}${e.venue_city ? `, ${e.venue_city}` : ""}` : ""}</p>
        {brochureUrl && <a href={`${brochureUrl}?download=${encodeURIComponent(`${e.code}-brochure.pdf`)}`} download={`${e.code}-brochure.pdf`} className="mt-4 inline-flex rounded-full border border-crimson px-4 py-2 text-sm font-semibold text-crimson hover:bg-crimson hover:text-white">Download brochure</a>}
      </li>
    );
  })}</ul>;
}
export default function Page() {
  return <PageShell title="Previous Editions" eyebrow="Archive"><Suspense fallback={<p>Loading…</p>}><List /></Suspense></PageShell>;
}
