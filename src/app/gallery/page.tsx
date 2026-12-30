import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { GalleryGrid } from "@/components/content/GalleryGrid";
import { EmptyState } from "@/components/public/Section";
import { getGallery } from "@/modules/content/queries";
import { mediaUrl } from "@/modules/content/media";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";

export const metadata: Metadata = { title: "Photo Gallery · Influencia" };

export default function Page({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  return <Suspense fallback={<p>Loading…</p>}><GalleryPage searchParams={searchParams} /></Suspense>;
}

async function GalleryPage({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  const params = await searchParams;
  const edition = (params.edition ? await getEditionByCode(params.edition) : null) ?? await getActiveEdition();
  const { items } = await getGallery({ editionCode: edition.code });
  const images = items.flatMap((g) => { const src = mediaUrl(g.storage_path); return src ? [{ id: g.id, src, caption: g.caption }] : []; });
  return (
    <PageShell title="Photo Gallery" eyebrow="Media" selectedEdition={edition}>
      {images.length ? <GalleryGrid images={images} /> : <EmptyState>Gallery photos will appear here once uploaded.</EmptyState>}
    </PageShell>
  );
}
