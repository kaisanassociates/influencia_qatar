import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";
import { getContacts } from "@/modules/content/queries";

export const metadata: Metadata = { title: "Contact · Influencia" };

export default function Page({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  return <Suspense fallback={<main className="min-h-screen" aria-busy="true" />}><ContactPage searchParams={searchParams} /></Suspense>;
}

async function ContactPage({ searchParams }: { searchParams: Promise<{ edition?: string }> }) {
  const params = await searchParams;
  const edition = (params.edition ? await getEditionByCode(params.edition) : null) ?? await getActiveEdition();
  const contacts = await getContacts(edition.code);
  return (
    <PageShell title="Contact" eyebrow="Get in touch" selectedEdition={edition}>
      <ul className="space-y-2">{contacts.map((c) => <li key={c.name}>{c.name}: <a className="underline underline-offset-4" href={`tel:+${c.wa}`}>{c.phone}</a></li>)}</ul>
    </PageShell>
  );
}
