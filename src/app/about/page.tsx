import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";

export const metadata: Metadata = { title: "About Influencia · Influencia" };

export default function Page({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  return <Suspense fallback={<main className="min-h-screen" aria-busy="true" />}><AboutPage searchParams={searchParams} /></Suspense>;
}

async function AboutPage({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  const params = await searchParams;
  const edition = (params.edition ? await getEditionByCode(params.edition) : null) ?? await getActiveEdition();
  return (
    <PageShell title="About Influencia" eyebrow="Influencia" selectedEdition={edition}>
      <p>Influencia — {edition.editionLabel} is a {edition.duration} programming workshop led by {edition.speaker}, held on {edition.dateLabel} at {edition.venue}, {edition.city}. The framework behind it is the PRP Framework: Program Personal Mastery, Strengthen Relationships and Elevate Professional Excellence.</p>
    </PageShell>
  );
}
