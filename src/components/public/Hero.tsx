import Image from "next/image";
import fs from "node:fs";
import path from "node:path";
import { getActiveEdition } from "@/modules/events/active-edition";
import { CircleField } from "@/components/motion/CircleField";
import { TextReveal } from "@/components/motion/TextReveal";
import { Countdown } from "@/components/motion/Countdown";
import { ImageReveal } from "@/components/motion/ImageReveal";
import { Reveal } from "@/components/motion/Reveal";
import { ButtonLink } from "./Button";
import { getBranding } from "@/modules/content/queries";
import { mediaUrl } from "@/modules/content/media";

/** Optional official cut-out. Drop the file in public/brand/speaker/; no placeholder person is ever generated. */
function speakerSrc() {
  for (const f of ["rashid-gazzali.webp", "rashid-gazzali.png"]) {
    if (fs.existsSync(path.join(process.cwd(), "public/brand/speaker", f))) return `/brand/speaker/${f}`;
  }
  return null;
}

export async function Hero() {
  const edition = await getActiveEdition();
  // Admin-uploaded portrait wins; the file in public/brand/speaker/ is the fallback.
  const b = await getBranding();
  const uploaded = mediaUrl(b.speaker_path);
  const photo = uploaded ?? speakerSrc();
  const circle = !!uploaded && b.speaker_style === "circle";
  const alt = b.speaker_alt || edition.speaker;
  return (
    <section className="relative isolate overflow-hidden bg-[image:var(--gradient-hero)] text-white">
      <span aria-hidden className="qatar-geometry pointer-events-none absolute inset-0 -z-10 opacity-90" />
      <CircleField className="absolute -left-48 -top-48 -z-10 w-[44rem] opacity-45 sm:w-[56rem]" />
      <CircleField className="absolute -bottom-64 -right-48 -z-10 w-[40rem] opacity-35 sm:w-[52rem]" />

      <div className="mx-auto grid min-h-[88svh] max-w-7xl items-center gap-12 px-5 pb-16 pt-32 lg:grid-cols-[1.08fr_0.92fr] lg:pb-20">
        <div className="relative z-10">
          <Reveal>
            <p className="inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-medium uppercase tracking-[0.22em] text-white/90 backdrop-blur">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />
              {edition.editionLabel}
            </p>
          </Reveal>
          <h1 className="mt-8 font-serif text-[clamp(4rem,10vw,8.5rem)] font-medium leading-[0.92] tracking-[-0.055em]">
            <TextReveal text={edition.title} delay={0.05} />
          </h1>
          <Reveal delay={0.15}>
            <p className="mt-5 max-w-xl font-serif text-2xl leading-snug text-white/90 sm:text-3xl">{edition.tagline}</p>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-white/75 sm:text-lg">{edition.duration} with {edition.speaker}</p>
          </Reveal>
          <Reveal delay={0.2} className="mt-8 grid max-w-xl grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/15 bg-black/10 p-4 backdrop-blur-sm sm:p-5">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-gold">Date</p>
              <p className="mt-2 font-serif text-lg sm:text-xl">{edition.day} {edition.monthYear}</p>
              <p className="mt-1 text-sm text-white/65">{edition.weekday}</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-black/10 p-4 backdrop-blur-sm sm:p-5">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-gold">Venue</p>
              <p className="mt-2 font-serif text-lg sm:text-xl">{edition.venue}</p>
              <p className="mt-1 text-sm text-white/65">{edition.city}</p>
            </div>
          </Reveal>
          <Reveal delay={0.25} className="mt-7"><Countdown targetIso={edition.startsAtIso} endIso={edition.endsAtIso} /></Reveal>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/register">Reserve Your Seat</ButtonLink>
            <ButtonLink href="/programme" variant="ghost">Explore the Programme</ButtonLink>
          </div>
        </div>

        <ImageReveal delay={0.2} className={`relative mx-auto aspect-[4/5] w-full max-w-md ${photo ? "" : "hidden lg:block"}`}>
          <div aria-hidden className="absolute inset-[5%] rounded-[2rem] border border-gold/40 bg-white/5 shadow-[0_32px_100px_rgba(0,0,0,0.28)] backdrop-blur-sm" />
          <div aria-hidden className="absolute inset-[9%] rounded-[1.5rem] border border-white/15" />
          {photo && circle ? (
            <div className="absolute inset-[10%] overflow-hidden rounded-full border border-gold/50 bg-black/10 p-2">
              <div className="relative h-full w-full overflow-hidden rounded-full">
                <Image src={photo} alt={alt} fill priority sizes="(min-width:1024px) 36vw, 80vw" className="object-cover object-top" />
              </div>
            </div>
          ) : photo ? (
            <div className="absolute inset-[8%]">
              <Image src={photo} alt={alt} fill priority sizes="(min-width:1024px) 40vw, 90vw" className="object-contain object-bottom" />
            </div>
          ) : (
            <div className="absolute inset-0 flex items-end justify-center pb-8 text-center text-sm uppercase tracking-[0.24em] text-white/75">
              {edition.speaker}
            </div>
          )}
          <div aria-hidden className="absolute bottom-[4%] left-[12%] h-1 w-20 rounded-full bg-gold" />
        </ImageReveal>
      </div>
    </section>
  );
}
