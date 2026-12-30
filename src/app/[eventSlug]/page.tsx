import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EditionHome } from "@/components/public/EditionHome";
import { getEditionBySlug } from "@/modules/events/active-edition";

export async function generateMetadata({ params }: PageProps<"/[eventSlug]">): Promise<Metadata> {
  const { eventSlug } = await params;
  const edition = await getEditionBySlug(eventSlug);
  if (!edition) return { title: "Event not found · Influencia" };
  return {
    title: `${edition.publicName} · Influencia`,
    description: `${edition.tagline} ${edition.dateLabel} at ${edition.venue}, ${edition.city}.`,
  };
}

export default function EditionPage({ params }: PageProps<"/[eventSlug]">) {
  return <Suspense fallback={<main className="min-h-screen" aria-busy="true" />}><EditionContent params={params} /></Suspense>;
}

async function EditionContent({ params }: { params: Promise<{ eventSlug: string }> }) {
  const { eventSlug } = await params;
  const edition = await getEditionBySlug(eventSlug);
  if (!edition) notFound();
  return <EditionHome edition={edition} />;
}
