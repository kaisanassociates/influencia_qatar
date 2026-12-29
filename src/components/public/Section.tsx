import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/Reveal";

export function Section({ id, eyebrow, title, children, tone = "light" }: {
  id?: string; eyebrow?: string; title: string; children: ReactNode; tone?: "light" | "white" | "dark";
}) {
  const bg = tone === "dark" ? "bg-maroon-deep text-white" : tone === "white" ? "bg-white/85" : "bg-warm/80";
  return (
    <section id={id} className={`relative py-20 sm:py-28 ${bg}`}>
      <div className="mx-auto max-w-7xl px-5">
        <Reveal>
          {eyebrow && <p className={`inline-flex border-b border-gold/70 pb-2 text-xs font-semibold uppercase tracking-[0.28em] ${tone === "dark" ? "text-gold" : "text-crimson"}`}>{eyebrow}</p>}
          <h2 className="mt-4 max-w-3xl font-serif text-4xl leading-[1.08] tracking-tight sm:text-5xl">{title}</h2>
        </Reveal>
        <div className="mt-10 sm:mt-12">{children}</div>
      </div>
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-current/30 p-10 text-center opacity-80">{children}</div>;
}
