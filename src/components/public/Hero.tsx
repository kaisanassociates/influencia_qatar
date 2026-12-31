import Image from "next/image";
import Link from "next/link";
import fs from "node:fs";
import path from "node:path";
import { getActiveEdition } from "@/modules/events/active-edition";
import { TextReveal } from "@/components/motion/TextReveal";
import { Countdown } from "@/components/motion/Countdown";
import { ImageReveal } from "@/components/motion/ImageReveal";
import { Reveal } from "@/components/motion/Reveal";
import { ButtonLink } from "./Button";
import { RegistrationGate } from "./RegistrationGate";
import { getBranding, getRegistrationLegalReady } from "@/modules/content/queries";
import { mediaUrl } from "@/modules/content/media";
import type { ActiveEdition } from "@/modules/events/edition-model";

/** Optional official cut-out. Drop the file in public/brand/speaker/; no placeholder person is ever generated. */
function speakerSrc() {
  for (const f of ["rashid-gazzali.webp", "rashid-gazzali.png"]) {
    if (fs.existsSync(path.join(process.cwd(), "public/brand/speaker", f))) return `/brand/speaker/${f}`;
  }
  return null;
}

export async function Hero({ selectedEdition }: { selectedEdition?: ActiveEdition } = {}) {
  const edition = selectedEdition ?? await getActiveEdition();
  // Admin-uploaded portrait wins; the file in public/brand/speaker/ is the fallback.
  const b = await getBranding(edition.code);
  const legalReady = await getRegistrationLegalReady();
  const registrationInput = {
    registrationOpen: edition.registrationOpen, startsAt: edition.startsAtIso, endsAt: edition.endsAtIso,
    deadline: edition.registrationDeadlineIso, legalReady,
  };
  const uploaded = mediaUrl(b.speaker_path);
  const photo = uploaded ?? speakerSrc();
  const brochureUrl = mediaUrl(edition.siteConfig.brochure_path);
  const circle = !!uploaded && b.speaker_style === "circle";
  const alt = b.speaker_alt || edition.speaker;
  return (
    <section className="uae-flag-hero relative overflow-hidden text-charcoal">
      <div aria-hidden className="pointer-events-none absolute -right-40 top-20 h-[32rem] w-[32rem] rounded-full bg-warm blur-3xl" />
      {mediaUrl(b.skyline_path) ? <Image aria-hidden src={mediaUrl(b.skyline_path)!} alt="" width={1200} height={400} className="pointer-events-none absolute bottom-16 right-0 z-0 hidden h-56 w-[42rem] object-contain object-bottom opacity-25 lg:block" /> : <svg aria-hidden="true" viewBox="0 0 720 240" className="pointer-events-none absolute bottom-16 right-0 z-0 hidden h-56 w-[42rem] text-gold opacity-20 lg:block">
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M0 220h720" />
          <path d="M55 220v-62h44v62m-38-62v-26h32v26m-26-26v-22h20v22m-14-22v-18h8v18" />
          <path d="M135 220v-92h58v92m-49-92v-28h40v28m-31-28v-20h22v20" />
          <path d="M235 220v-132h64v132m-54-132v-33h44v33m-34-33v-24h24v24m-14-24v-24h4v24" />
          <path d="M344 220v-72h48v72m-39-72v-24h30v24" />
          <path d="M430 220v-112h66v112m-56-112v-28h46v28m-36-28v-18h26v18m-16-18v-16h6v16" />
          <path d="M535 220v-82h54v82m-45-82v-24h36v24" />
          <path d="M620 220v-61h42v61m-34-61v-21h26v21" />
        </g>
      </svg>}
      <div className="relative z-10 mx-auto grid min-h-[82svh] max-w-6xl items-center gap-8 px-5 pb-10 pt-32 lg:grid-cols-[1fr_0.9fr] lg:gap-14 lg:pb-12">
        <div className="relative z-10">
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full border border-crimson/15 bg-warm px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
              <span aria-hidden className="h-2 w-2 rounded-full bg-crimson" />
              Influencia · {edition.editionLabel}
            </p>
          </Reveal>
          <h1 className="mt-7 max-w-3xl font-sans text-[clamp(2.6rem,6.3vw,5rem)] font-semibold leading-[1.02] tracking-[-0.055em] text-crimson">
            <TextReveal text={edition.title} delay={0.05} />
          </h1>
          <Reveal delay={0.15}>
            <p className="mt-5 max-w-xl text-xl leading-snug text-charcoal sm:text-2xl">{edition.tagline}</p>
            <p className="mt-3 max-w-lg text-base leading-relaxed text-charcoal/70 sm:text-lg">{edition.duration} with {edition.speaker}</p>
          </Reveal>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <RegistrationGate input={registrationInput} compact>
              <ButtonLink href={`/register?edition=${encodeURIComponent(edition.code)}`} variant="home">Reserve your seat</ButtonLink>
            </RegistrationGate>
            <Link href="/programme" className="inline-flex items-center gap-2 rounded-lg border border-crimson/20 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal transition hover:bg-warm">
              Explore the programme <span aria-hidden className="text-crimson">→</span>
            </Link>
            {brochureUrl && <a href={`${brochureUrl}?download=${encodeURIComponent(`${edition.code}-brochure.pdf`)}`} download={`${edition.code}-brochure.pdf`} className="inline-flex items-center gap-2 rounded-lg border border-crimson/20 px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-charcoal transition hover:bg-warm">Download brochure</a>}
          </div>
          <p className="mt-4 text-sm text-charcoal/65">Limited to {edition.capacity} seats · {edition.editionLabel}</p>
          <Reveal delay={0.3} className="mt-7"><Countdown targetIso={edition.startsAtIso} endIso={edition.endsAtIso} variant="light" /></Reveal>
        </div>

        <ImageReveal delay={0.2} className="relative mx-auto aspect-[4/5] w-full max-w-md">
          <div aria-hidden className="absolute inset-[5%] rounded-[48%_48%_1.5rem_1.5rem] border border-crimson/15 bg-warm shadow-[0_32px_90px_rgba(43,10,16,0.12)]" />
          <div aria-hidden className="absolute inset-[8%] overflow-hidden rounded-[48%_48%_1.2rem_1.2rem] bg-[image:var(--gradient-hero)] opacity-90" />
          <div aria-hidden className="absolute inset-[10%] rounded-[45%_45%_1rem_1rem] border border-white/35" />
          {photo && circle ? (
            <div className="absolute inset-[12%] overflow-hidden rounded-full border border-white/50 bg-white/10 p-2">
              <div className="relative h-full w-full overflow-hidden rounded-full">
                <Image src={photo} alt={alt} fill preload sizes="(min-width:1024px) 36vw, 80vw" className="object-cover object-top" />
              </div>
            </div>
          ) : photo ? (
            <div className="absolute inset-[8%]">
              <Image src={photo} alt={alt} fill preload sizes="(min-width:1024px) 40vw, 90vw" className="object-contain object-bottom" />
            </div>
          ) : (
            <div className="absolute inset-[12%] flex items-center justify-center rounded-[45%_45%_1rem_1rem] bg-gradient-to-b from-crimson/10 to-crimson/25 p-8 text-center text-sm uppercase tracking-[0.24em] text-crimson">
              {edition.editionLabel}
            </div>
          )}
          <div className="absolute bottom-[5%] left-[4%] rounded-xl border border-rose-200 bg-white px-4 py-3 shadow-lg">
            <p className="font-semibold text-charcoal">{edition.speaker}</p>
            <p className="mt-1 text-xs uppercase tracking-[0.16em] text-crimson">{edition.editionLabel}</p>
          </div>
        </ImageReveal>
        <aside aria-label="Event details" className="grid gap-5 rounded-2xl border border-rose-200 bg-warm p-5 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-rose-200 lg:p-6">
          <div className="sm:col-span-2 lg:col-span-1 lg:px-4 lg:first:pl-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-crimson">{edition.editionLabel}</p>
            <p className="mt-2 font-semibold">{edition.title}</p>
          </div>
          <div className="lg:px-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-charcoal/55">Date</p>
            <p className="mt-2 font-semibold">{edition.dateLabel}</p>
          </div>
          <div className="lg:px-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-charcoal/55">Venue</p>
            <p className="mt-2 font-semibold">{edition.venue}</p>
            <p className="mt-1 text-sm text-charcoal/65">{edition.city}</p>
          </div>
          <div className="lg:px-5 lg:pr-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-charcoal/55">Duration · Capacity</p>
            <p className="mt-2 font-semibold">{edition.duration} · {edition.capacity} seats</p>
            <p className="mt-1 text-sm text-charcoal/65">With {edition.speaker}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
