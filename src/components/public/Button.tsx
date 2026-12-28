import Link from "next/link";
import type { ReactNode } from "react";

const styles = {
  primary: "bg-gold text-maroon-deep shadow-[0_10px_30px_rgba(15,4,8,0.2)] hover:bg-white hover:shadow-[0_14px_36px_rgba(0,0,0,0.24)]",
  solid: "bg-crimson text-white shadow-sm hover:bg-maroon",
  ghost: "border border-white/35 bg-white/5 text-white backdrop-blur-sm hover:border-gold hover:bg-white/10",
  home: "bg-crimson text-white shadow-sm hover:bg-maroon",
} as const;

export function ButtonLink({ href, children, variant = "primary", external }: {
  href: string; children: ReactNode; variant?: keyof typeof styles; external?: boolean;
}) {
  const shape = variant === "home" ? "rounded-lg" : "rounded-full";
  const cls = `inline-flex items-center justify-center ${shape} px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] transition duration-300 hover:-translate-y-0.5 ${styles[variant]}`;
  return external
    ? <a href={href} className={cls} target="_blank" rel="noopener noreferrer">{children}</a>
    : <Link href={href} className={cls}>{children}</Link>;
}
