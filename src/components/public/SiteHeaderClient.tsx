"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

export function SiteHeaderClient({ nav, editions, selectedEditionSlug, registerHref, logo, logoAlt, variant = "default" }: {
  nav: { href: string; label: string }[];
  editions: { code: string; publicName: string; publicSlug: string }[];
  selectedEditionSlug?: string;
  registerHref: string;
  logo?: string | null;
  logoAlt?: string;
  variant?: "default" | "home";
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const home = variant === "home";
  const showEditionSelect = editions.length > 1;
  const homeHref = selectedEditionSlug ? `/${encodeURIComponent(selectedEditionSlug)}` : "/";
  const changeEdition = (value: string) => { if (value) router.push(`/${encodeURIComponent(value)}`); };
  const editionSelect = (id: string, className: string) => <div><label className="sr-only" htmlFor={id}>Choose an event</label>
    <select id={id} aria-label="Choose an event" value={selectedEditionSlug ?? ""} onChange={(event) => changeEdition(event.target.value)} className={className}>
      {editions.map((e) => <option key={e.code} value={e.publicSlug}>{e.publicName}</option>)}
    </select></div>;

  // Escape closes the menu and returns focus to the toggle; background scroll is locked while it is open; focus moves into the menu.
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    navRef.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); toggleRef.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prevOverflow; document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <header className={home
      ? "fixed left-1/2 top-4 z-50 w-[calc(100%-2rem)] max-w-6xl -translate-x-1/2 rounded-xl border border-rose-200/90 bg-white/80 text-charcoal shadow-[0_8px_30px_rgba(43,10,16,0.1)] backdrop-blur-xl"
      : "fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-maroon-deep/75 text-white shadow-[0_8px_30px_rgba(22,5,12,0.12)] backdrop-blur-xl"}>
      <div className={`mx-auto flex max-w-7xl items-center justify-between ${home ? "px-3 py-2" : "px-5 py-4"}`}>
        <Link href={homeHref} className={`inline-flex items-center gap-3 font-display text-2xl uppercase tracking-wide ${home ? "text-crimson" : "text-white"}`} onClick={() => setOpen(false)} aria-label="Influencia home">
          {logo ? <Image src={logo} alt={logoAlt ?? "Influencia"} width={200} height={48} loading="eager" className="h-10 w-auto max-w-[11rem] object-contain" /> : "Influencia"}
        </Link>
        <nav aria-label="Primary" className={`hidden items-center gap-6 text-sm lg:flex ${home ? "text-charcoal/75" : "text-white/85"}`}>
          {nav.map((n) => <Link key={n.href} href={n.href} className={`transition ${home ? "hover:text-crimson" : "hover:text-gold"}`}>{n.label}</Link>)}
          {showEditionSelect && editionSelect("public-edition-select-desktop", `max-w-52 rounded-lg border px-3 py-2 text-sm font-medium ${home ? "border-rose-200 bg-white text-charcoal" : "border-white/20 bg-maroon-deep text-white"}`)}
          <Link href={registerHref} className={home
            ? "rounded-lg bg-crimson px-5 py-2.5 font-semibold text-white transition hover:bg-maroon"
            : "rounded-full border border-gold/60 bg-gold px-5 py-2.5 font-semibold text-maroon-deep transition hover:bg-white hover:text-maroon-deep"}>Reserve Your Seat</Link>
        </nav>
        <button ref={toggleRef} type="button" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}
          className={`flex h-11 w-11 flex-col items-center justify-center gap-1.5 rounded-full border transition lg:hidden ${home ? "border-rose-200 hover:bg-warm" : "border-white/20 hover:bg-white/10"}`} onClick={() => setOpen((v) => !v)}>
          <span className={`h-0.5 w-6 transition ${home ? "bg-charcoal" : "bg-white"} ${open ? "translate-y-2 rotate-45" : ""}`} />
          <span className={`h-0.5 w-6 transition ${home ? "bg-charcoal" : "bg-white"} ${open ? "opacity-0" : ""}`} />
          <span className={`h-0.5 w-6 transition ${home ? "bg-charcoal" : "bg-white"} ${open ? "-translate-y-2 -rotate-45" : ""}`} />
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav ref={navRef} id="mobile-nav" aria-label="Mobile" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }} className={`mx-0 mt-2 rounded-xl border p-6 shadow-2xl backdrop-blur-xl lg:hidden ${home ? "border-rose-200 bg-white text-charcoal" : "border-white/10 bg-maroon-deep/98 text-white"}`}>
            <ul className="flex flex-col gap-4 text-lg">
              {showEditionSelect && <li>{editionSelect("public-edition-select-mobile", `w-full rounded-lg border px-3 py-3 text-base font-medium ${home ? "border-rose-200 bg-white text-charcoal" : "border-white/20 bg-maroon-deep text-white"}`)}</li>}
              {nav.map((n) => <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)}>{n.label}</Link></li>)}
              <li><Link href={registerHref} onClick={() => setOpen(false)} className={`mt-2 inline-block rounded-lg px-6 py-3 font-semibold ${home ? "bg-crimson text-white" : "rounded-full bg-gold text-maroon-deep"}`}>Reserve Your Seat</Link></li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
