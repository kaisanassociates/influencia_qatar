"use client";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

export function SiteHeaderClient({ nav, logo, logoAlt }: { nav: { href: string; label: string }[]; logo?: string | null; logoAlt?: string }) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);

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
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-maroon-deep/75 text-white shadow-[0_8px_30px_rgba(22,5,12,0.12)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
        <Link href="/" className="font-display text-2xl uppercase tracking-wide text-white" onClick={() => setOpen(false)} aria-label="Influencia home">
          {logo ? <Image src={logo} alt={logoAlt ?? "Influencia"} width={200} height={48} priority className="h-10 w-auto max-w-[11rem] object-contain" /> : "Influencia"}
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-7 text-sm text-white/85 lg:flex">
          {nav.map((n) => <Link key={n.href} href={n.href} className="transition hover:text-gold">{n.label}</Link>)}
          <Link href="/register" className="rounded-full border border-gold/60 bg-gold px-5 py-2.5 font-semibold text-maroon-deep transition hover:bg-white hover:text-maroon-deep">Reserve Your Seat</Link>
        </nav>
        <button ref={toggleRef} type="button" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}
          className="flex h-11 w-11 flex-col items-center justify-center gap-1.5 rounded-full border border-white/20 transition hover:bg-white/10 lg:hidden" onClick={() => setOpen((v) => !v)}>
          <span className={`h-0.5 w-6 bg-white transition ${open ? "translate-y-2 rotate-45" : ""}`} />
          <span className={`h-0.5 w-6 bg-white transition ${open ? "opacity-0" : ""}`} />
          <span className={`h-0.5 w-6 bg-white transition ${open ? "-translate-y-2 -rotate-45" : ""}`} />
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav ref={navRef} id="mobile-nav" aria-label="Mobile" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }} className="mx-4 rounded-2xl border border-white/10 bg-maroon-deep/98 p-6 shadow-2xl backdrop-blur-xl lg:hidden">
            <ul className="flex flex-col gap-4 text-lg text-white">
              {nav.map((n) => <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)}>{n.label}</Link></li>)}
              <li><Link href="/register" onClick={() => setOpen(false)} className="mt-2 inline-block rounded-full bg-gold px-6 py-3 font-semibold text-maroon-deep">Reserve Your Seat</Link></li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
