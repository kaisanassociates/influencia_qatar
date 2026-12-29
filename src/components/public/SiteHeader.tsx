import Image from "next/image";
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
  return (
    <>
      <SiteHeaderClient variant={variant} nav={items} logo={mediaUrl(branding.logo_path)} logoAlt={branding.logo_alt || "Influencia"} />
      {variant === "home" && (
        <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-40 w-56 opacity-30 sm:w-80">
          <Image src="/brand/reference/uae-flag-ribbon.png.png" alt="" width={1080} height={1080} sizes="(min-width: 640px) 20rem, 14rem"
            className="h-auto w-full select-none" />
        </div>
      )}
    </>
  );
}
