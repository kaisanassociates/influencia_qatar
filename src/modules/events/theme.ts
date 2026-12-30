import type { CSSProperties } from "react";
import type { ActiveEdition } from "./edition-model";

type ThemeStyle = CSSProperties & Record<`--${string}`, string>;

export function editionThemeStyle(edition: ActiveEdition): ThemeStyle {
  const { theme, pattern } = edition.siteConfig;
  const size = `${pattern.size}px`;
  const backgroundImage = pattern.type === "dots"
    ? `radial-gradient(${pattern.color}66 1px, transparent 1px)`
    : pattern.type === "grid"
      ? `linear-gradient(${pattern.color}22 1px, transparent 1px), linear-gradient(90deg, ${pattern.color}22 1px, transparent 1px)`
      : pattern.type === "waves"
        ? `radial-gradient(ellipse at 50% 0%, ${pattern.color}22, transparent 70%)`
        : pattern.type === "flag-edge"
          ? `linear-gradient(to bottom, ${pattern.color} 0 33%, ${theme.surface} 33% 66%, ${pattern.color} 66% 100%)`
          : "none";
  return {
    "--brand-crimson": theme.primary,
    "--brand-maroon": theme.secondary,
    "--brand-maroon-deep": theme.deep,
    "--brand-maroon-base": theme.deep,
    "--brand-warm-white": theme.surface,
    "--brand-charcoal": theme.text,
    "--brand-gold": theme.accent,
    "--surface": theme.surface,
    "--on-surface": theme.text,
    "--accent": theme.accent,
    "--gradient-hero": `linear-gradient(90deg, ${theme.gradient_start}, ${theme.gradient_end})`,
    backgroundColor: theme.surface,
    backgroundImage,
    backgroundSize: pattern.type === "dots" || pattern.type === "grid" ? `${size} ${size}` : pattern.type === "flag-edge" ? `${size} 100%` : "cover",
    backgroundPosition: pattern.type === "flag-edge" ? "left top" : "center",
    backgroundRepeat: pattern.type === "flag-edge" ? "repeat-y" : "repeat",
  };
}
