import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/public/PageShell";
import { RegistrationForm } from "@/components/public/registration/RegistrationForm";
import { RegistrationGate } from "@/components/public/RegistrationGate";
import { getActiveEdition, getEditionByCode } from "@/modules/events/active-edition";
import { getPublicInfo } from "@/modules/events/public-info";
import { getContacts, getRegistrationFormConfig, getRegistrationLegalReady } from "@/modules/content/queries";
import { notFound } from "next/navigation";
import type { ActiveEdition } from "@/modules/events/edition-model";

type SearchParams = Promise<{ edition?: string }>;

async function selectedEdition(searchParams: SearchParams): Promise<ActiveEdition> {
  const { edition: code } = await searchParams;
  if (!code) return getActiveEdition();
  const edition = await getEditionByCode(code);
  if (!edition) notFound();
  return edition;
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const e = await selectedEdition(searchParams);
  return { title: "Register · Influencia", description: `Reserve your seat for ${e.title} ${e.editionLabel}, ${e.dateLabel}.` };
}

async function Facts({ code }: { code: string }) {
  const info = await getPublicInfo(code);
  if (!info.fee && !info.seats) return null;
  return (
    <ul className="mb-8 flex flex-wrap gap-3 text-sm font-semibold">
      {info.fee && <li className="rounded-full bg-crimson/10 px-4 py-2 text-crimson">Registration fee: {info.fee.label}{info.fee.discountLabel ? ` (${info.fee.discountLabel})` : ""}</li>}
      {info.seats && (info.seats.soldOut
        ? <li className="rounded-full bg-charcoal/10 px-4 py-2">All seats are taken — contact the team about the waiting list</li>
        : <li className={`rounded-full px-4 py-2 ${info.seats.low ? "bg-amber-100 text-amber-900" : "bg-charcoal/10"}`}>{info.seats.low ? `Hurry — only ${info.seats.remaining} seats left` : `${info.seats.remaining} seats remaining`}</li>)}
    </ul>
  );
}

async function Form({ e }: { e: ActiveEdition }) {
  const [legalReady, contacts, formConfig] = await Promise.all([
    getRegistrationLegalReady(), getContacts(e.code), getRegistrationFormConfig(e.code),
  ]);
  return (
    <RegistrationGate input={{
      registrationOpen: e.registrationOpen, startsAt: e.startsAtIso, endsAt: e.endsAtIso,
      deadline: e.registrationDeadlineIso, legalReady,
    }}>
      <Suspense fallback={null}><Facts code={e.code} /></Suspense>
      <RegistrationForm editionTitle={e.title} editionLabel={e.editionLabel} editionCode={e.code} officeWa={contacts[0]?.wa ?? null} formConfig={formConfig} />
    </RegistrationGate>
  );
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<main className="min-h-screen" aria-busy="true" />}><RegisterPage searchParams={searchParams} /></Suspense>;
}

async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  const e = await selectedEdition(searchParams);
  return (
    <PageShell title="Reserve Your Seat" eyebrow={`${e.publicName} · ${e.dateLabel}`} selectedEdition={e}>
      <p className="mb-6 text-charcoal/80">Open to entrepreneurs, corporate professionals, college faculty, students, business owners, managers and leaders, and the general public.</p>
      <Suspense fallback={<p>Loading the form…</p>}><Form e={e} /></Suspense>
    </PageShell>
  );
}
