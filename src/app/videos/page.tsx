import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { VideoBlock } from "@/components/content/blocks";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";

export const metadata: Metadata = { title: "Videos · Influencia", description: "Watch videos from Influencia." };

export default function Page({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  return <Suspense fallback={<main className="min-h-screen" aria-busy="true" />}><VideosPage searchParams={searchParams} /></Suspense>;
}

async function VideosPage({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  const params = await searchParams;
  const edition = (params.edition ? await getEditionByCode(params.edition) : null) ?? await getActiveEdition();
  return <PageShell title="Videos" eyebrow="Media" selectedEdition={edition}><VideoBlock editionId={edition.id} featuredOnly={false} limit={60} /></PageShell>;
}
