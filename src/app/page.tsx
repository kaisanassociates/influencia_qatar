import { SiteHeader } from "@/components/public/SiteHeader";
import { Hero } from "@/components/public/Hero";
import { Footer } from "@/components/public/Footer";
import { HomeSection } from "@/components/public/HomeSections";
import { getSections } from "@/modules/content/queries";
import { JsonLd } from "@/components/public/JsonLd";
import { getActiveEdition } from "@/modules/events/active-edition";

export default async function Home() {
  const edition = await getActiveEdition();
  const sections = (await getSections()).filter((s) => s.status === "published").sort((a, b) => a.sort_order - b.sort_order);
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "Event", name: `${edition.title} – ${edition.editionLabel}`, description: edition.tagline,
        startDate: edition.startsAtIso, endDate: edition.endsAtIso, eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode", eventStatus: "https://schema.org/EventScheduled",
        location: { "@type": "Place", name: edition.venue, address: { "@type": "PostalAddress", addressLocality: edition.shortCity, addressRegion: "Kerala", addressCountry: "IN" } },
        organizer: { "@type": "Organization", name: "Influencia Team" }, performer: { "@type": "Person", name: edition.speaker },
      }} />
      <SiteHeader />
      <main id="main">
        <Hero />
        {sections.map((s) => <HomeSection key={s.id} s={s} />)}
      </main>
      <Footer />
    </>
  );
}
