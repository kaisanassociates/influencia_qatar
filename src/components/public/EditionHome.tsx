import { notFound } from "next/navigation";
import { Hero } from "@/components/public/Hero";
import { Footer } from "@/components/public/Footer";
import { HomeSection } from "@/components/public/HomeSections";
import { SiteHeader } from "@/components/public/SiteHeader";
import { JsonLd } from "@/components/public/JsonLd";
import { CinematicIntro } from "@/components/public/CinematicIntro";
import { getSections } from "@/modules/content/queries";
import { getEditionBySlug } from "@/modules/events/active-edition";
import { editionThemeStyle } from "@/modules/events/theme";
import type { ActiveEdition } from "@/modules/events/edition-model";
import styles from "./HomePage.module.css";

export async function EditionHome({ edition }: { edition: ActiveEdition }) {
  if (!edition.id) notFound();
  const sections = (await getSections(edition.id)).filter((s) => s.status === "published").sort((a, b) => a.sort_order - b.sort_order);
  const homeNav = [
    { type: "highlights", href: "#highlights", label: "What you get" },
    { type: "prp", href: "#prp", label: "PRP Framework" },
    { type: "about", href: "#about", label: "About" },
    { type: "contact", href: "#contact", label: "Contact" },
  ].filter(({ type }) => sections.some((section) => section.type === type)).map(({ href, label }) => ({ href, label }));
  return (
    <div className={`${styles.home} dubai-flag-background`} style={editionThemeStyle(edition)}>
      <CinematicIntro editionLabel={edition.editionLabel} />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "Event", name: `${edition.title} – ${edition.editionLabel}`, description: edition.tagline,
        startDate: edition.startsAtIso, endDate: edition.endsAtIso, eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        location: { "@type": "Place", name: edition.venue, address: { "@type": "PostalAddress", addressLocality: edition.city } },
        organizer: { "@type": "Organization", name: edition.organizer }, performer: { "@type": "Person", name: edition.speaker },
      }} />
      <SiteHeader variant="home" navItems={homeNav} edition={edition} />
      <main id="main">
        <Hero selectedEdition={edition} />
        {sections.map((s) => <HomeSection key={s.id} s={s} edition={edition} />)}
      </main>
      <Footer variant="home" selectedEdition={edition} />
    </div>
  );
}

export async function EditionRouteHome({ slug }: { slug: string }) {
  const edition = await getEditionBySlug(slug);
  if (!edition) notFound();
  return <EditionHome edition={edition} />;
}
