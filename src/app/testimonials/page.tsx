import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { TestimonialBlock } from "@/components/content/blocks";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";

export const metadata: Metadata = { title: "Testimonials · Influencia" };

export default function Page({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  return <Suspense fallback={<main className="min-h-screen" aria-busy="true" />}><TestimonialsPage searchParams={searchParams} /></Suspense>;
}

async function TestimonialsPage({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  const params = await searchParams;
  const edition = (params.edition ? await getEditionByCode(params.edition) : null) ?? await getActiveEdition();
  return <PageShell title="Testimonials" eyebrow="Media" selectedEdition={edition}><TestimonialBlock editionId={edition.id} limit={50} /></PageShell>;
}
