import { nav as defaultNav } from "@/modules/events/site-content";
import { getBranding, getNav } from "@/modules/content/queries";
import { mediaUrl } from "@/modules/content/media";
import { SiteHeaderClient } from "./SiteHeaderClient";

/** Navigation comes from the admin-editable `nav` setting, falling back to the built-in list. */
export async function SiteHeader({ variant = "default", navItems }: {
  variant?: "default" | "home";
  navItems?: { href: string; label: string }[];
}) {
  const [custom, branding] = await Promise.all([navItems ? Promise.resolve(null) : getNav(), getBranding()]);
  const items = navItems ?? (custom ? custom.filter((n) => n.visible) : [...defaultNav]).map((n) => ({ href: n.href, label: n.label }));
  return <SiteHeaderClient variant={variant} nav={items} logo={mediaUrl(branding.logo_path)} logoAlt={branding.logo_alt || "Influencia"} />;
}
