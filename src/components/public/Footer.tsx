import Link from "next/link";
import { edition as fallbackEdition, nav as defaultNav } from "@/modules/events/site-content";
import { getActiveEdition } from "@/modules/events/active-edition";
import { getBranding, getContacts, getNav, getSocialLinks } from "@/modules/content/queries";
import { mediaUrl } from "@/modules/content/media";
import Image from "next/image";
import type { ActiveEdition } from "@/modules/events/edition-model";

export async function Footer({ variant = "default", selectedEdition }: { variant?: "default" | "home"; selectedEdition?: ActiveEdition }) {
  const home = variant === "home";
  const edition = selectedEdition ?? await getActiveEdition();
  const [custom, social, branding, contacts] = await Promise.all([getNav(), getSocialLinks(), getBranding(edition.code), getContacts(edition.code)]);
  const logo = mediaUrl(branding.logo_path);
  const nav = custom ? custom.filter((n) => n.visible) : [...defaultNav];
  const scopedHref = (href: string) => {
    if (!href.startsWith("/") || href.startsWith("//")) return href;
    if (href === "/") return `/${edition.publicSlug}`;
    const [pathAndQuery, hash] = href.split("#", 2);
    const [pathname, query] = pathAndQuery.split("?", 2);
    const params = new URLSearchParams(query);
    params.set("edition", edition.code);
    return `${pathname}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };
  return (
    <footer className={`relative isolate overflow-hidden ${home ? "border-t border-rose-100 bg-white/85 text-charcoal/80" : "bg-maroon-deep text-white/80"}`}>
      <div className="relative z-10 mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-3">
        <div>
          {logo ? <Image src={logo} alt={branding.logo_alt || "Influencia"} width={220} height={56} className="h-12 w-auto max-w-[14rem] object-contain" /> : <p className={`font-display text-3xl uppercase ${home ? "text-crimson" : "text-white"}`}>Influencia</p>}
          <p className={`mt-3 text-xs font-semibold uppercase tracking-[0.18em] ${home ? "text-crimson" : "text-gold"}`}>{edition.editionLabel}</p>
          <p className="mt-2 text-sm">{edition.dateLabel}<br />{edition.venue}, {edition.city}</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-2 text-sm">
          {nav.map((n) => <Link key={n.href} href={scopedHref(n.href)} className={`transition ${home ? "hover:text-crimson" : "hover:text-gold"}`}>{n.label}</Link>)}
          <Link href="/registration-status" className={`transition ${home ? "hover:text-crimson" : "hover:text-gold"}`}>Registration Status</Link>
          <Link href="/certificates/verify" className={`transition ${home ? "hover:text-crimson" : "hover:text-gold"}`}>Verify Certificate</Link>
        </nav>
        <div className="text-sm">
          {contacts.map((c) => <p key={c.name} className="mb-2">{c.name}: <a className={`transition ${home ? "hover:text-crimson" : "hover:text-gold"}`} href={`tel:+${c.wa}`}>{c.phone}</a></p>)}
          {social.length > 0 && <p className="mt-4 flex flex-wrap gap-4">{social.map((s) => <a key={s.platform} href={s.url} rel="noopener noreferrer" target="_blank" className={`capitalize transition ${home ? "hover:text-crimson" : "hover:text-gold"}`}>{s.platform}</a>)}</p>}
        </div>
      </div>
      <div className={`relative z-10 border-t px-5 py-5 text-center text-xs ${home ? "border-charcoal/10" : "border-white/15"}`}>
        © {fallbackEdition.organizer.split(" / ")[1]} · <Link href="/privacy" className={`transition ${home ? "hover:text-crimson" : "hover:text-white"}`}>Privacy</Link> · <Link href="/terms" className={`transition ${home ? "hover:text-crimson" : "hover:text-white"}`}>Terms</Link>
      </div>
    </footer>
  );
}
