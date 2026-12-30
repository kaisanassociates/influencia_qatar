import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";
import { Footer } from "./Footer";
import { TextReveal } from "@/components/motion/TextReveal";
import type { ActiveEdition } from "@/modules/events/edition-model";
import { editionThemeStyle } from "@/modules/events/theme";

export function PageShell({ title, eyebrow, children, selectedEdition }: { title: string; eyebrow?: string; children: ReactNode; selectedEdition?: ActiveEdition }) {
  return (
    <>
      <SiteHeader edition={selectedEdition} />
      <main id="main" className="dubai-flag-background flex-1" style={selectedEdition ? editionThemeStyle(selectedEdition) : undefined}>
        <div className="relative isolate overflow-hidden bg-[image:var(--gradient-hero)] px-5 pb-20 pt-32 text-white">
          <div className="mx-auto max-w-7xl">
            {eyebrow && <p className="inline-flex rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs uppercase tracking-[0.22em] text-gold backdrop-blur">{eyebrow}</p>}
            <h1 className="mt-5 max-w-5xl font-serif text-4xl leading-[1.05] tracking-tight sm:text-6xl"><TextReveal text={title} /></h1>
          </div>
        </div>
        <div className="mx-auto -mt-10 w-full max-w-5xl px-4 pb-16 sm:px-6">
          <div className="rounded-[1.75rem] border border-charcoal/5 bg-white/90 px-5 py-8 shadow-[0_18px_70px_rgba(36,15,23,0.09)] backdrop-blur-sm sm:px-10 sm:py-12">
            <div className="text-base leading-relaxed sm:text-lg">{children}</div>
          </div>
        </div>
      </main>
      <Footer selectedEdition={selectedEdition} />
    </>
  );
}
