import Image from "next/image";
import { nav as defaultNav } from "@/modules/events/site-content";
import { getBranding, getNav } from "@/modules/content/queries";
import { mediaUrl } from "@/modules/content/media";
import { SiteHeaderClient } from "./SiteHeaderClient";
import { getActiveEdition, getActiveEditions } from "@/modules/events/active-edition";
import type { ActiveEdition } from "@/modules/events/edition-model";

/** Navigation comes from the admin-editable `nav` setting, falling back to the built-in list. */
export async function SiteHeader({ variant = "default", navItems, edition }: {
  variant?: "default" | "home";
  navItems?: { href: string; label: string }[];
  edition?: ActiveEdition;
}) {
  const [custom, active, defaultEdition] = await Promise.all([
    navItems ? Promise.resolve(null) : getNav(), getActiveEditions(), getActiveEdition(),
  ]);
  const items = navItems ?? (custom ? custom.filter((n) => n.visible) : [...defaultNav]).map((n) => ({ href: n.href, label: n.label }));
  const selected = edition ?? defaultEdition;
  const branding = await getBranding(selected.code);
  const scopedHref = (href: string) => {
    if (!href.startsWith("/") || href.startsWith("//")) return href;
    if (href === "/") return `/${selected.publicSlug}`;
    const [pathAndQuery, hash] = href.split("#", 2);
    const [pathname, query] = pathAndQuery.split("?", 2);
    const params = new URLSearchParams(query);
    params.set("edition", selected.code);
    return `${pathname}?${params.toString()}${hash ? `#${hash}` : ""}`;
  };
  const scopedItems = items.map((item) => ({ ...item, href: scopedHref(item.href) }));
  return (
    <>
      <SiteHeaderClient variant={variant} nav={scopedItems} editions={active.map((e) => ({ code: e.code, publicName: e.publicName, publicSlug: e.publicSlug }))}
        selectedEditionSlug={selected.publicSlug} registerHref={scopedHref(`/register?edition=${encodeURIComponent(selected.code)}`)}
        logo={mediaUrl(branding.logo_path)} logoAlt={branding.logo_alt || "Influencia"} />
      {variant === "home" && (
        <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-40 w-56 opacity-30 sm:w-80">
          <Image src={mediaUrl(branding.flag_path) ?? "/brand/reference/uae-flag-ribbon.png.png"} alt="" width={1080} height={1080} sizes="(min-width: 640px) 20rem, 14rem"
            className="h-auto w-full select-none" />
        </div>
      )}
    </>
  );
}
