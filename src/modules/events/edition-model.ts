import { edition as fallback } from "./site-content";
import { defaultEndIso, formatDay, formatLongDate, formatMonthYearShort, formatWeekday } from "./timing";
import { isSafeEditionBrochurePath } from "@/modules/content/media";

/** The columns of event_editions the public site may read (see migration 0017 for the column grant). */
export interface EditionRow {
  id: string; code: string; edition_number: number; title: string | null; subtitle: string | null; status?: string;
  starts_at: string | null; ends_at: string | null; registration_deadline: string | null; venue_name: string | null; venue_city: string | null;
  capacity: number; registration_open: boolean; public_name?: string | null; public_slug?: string | null;
  public_order?: number | null; public_active?: boolean; is_featured?: boolean; site_config?: unknown;
}

export interface EditionSiteConfig {
  branding: { speaker_path?: string; speaker_style?: "cutout" | "circle"; speaker_alt?: string; logo_path?: string; logo_alt?: string; flag_path?: string; skyline_path?: string };
  registration_form?: unknown;
  contacts?: unknown;
  display?: unknown;
  programme?: unknown;
  brochure_path?: string;
  theme: { primary: string; secondary: string; deep: string; surface: string; text: string; accent: string; gradient_start: string; gradient_end: string };
  pattern: { type: "none" | "dots" | "waves" | "grid" | "flag-edge"; color: string; size: number };
}

const DEFAULT_SITE_CONFIG: EditionSiteConfig = {
  branding: {},
  theme: {
    primary: "#c8102e", secondary: "#a50d26", deep: "#2b0a10", surface: "#fff1f3",
    text: "#2b0a10", accent: "#c8102e", gradient_start: "#8e0b20", gradient_end: "#c8102e",
  },
  pattern: { type: "flag-edge", color: "#c8102e", size: 24 },
};

const color = (value: unknown, fallback: string) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
const path = (value: unknown) => typeof value === "string" ? value : undefined;

function siteConfig(value: unknown): EditionSiteConfig {
  if (typeof value !== "object" || value === null) return DEFAULT_SITE_CONFIG;
  const v = value as Record<string, unknown>;
  const base = DEFAULT_SITE_CONFIG;
  const b = typeof v.branding === "object" && v.branding !== null ? v.branding as Record<string, unknown> : {};
  const t = typeof v.theme === "object" && v.theme !== null ? v.theme as Record<string, unknown> : {};
  const p = typeof v.pattern === "object" && v.pattern !== null ? v.pattern as Record<string, unknown> : {};
  const brochurePath = path(v.brochure_path);
  const patternType = ["none", "dots", "waves", "grid", "flag-edge"].includes(String(p.type))
    ? p.type as EditionSiteConfig["pattern"]["type"] : base.pattern.type;
  return {
    branding: {
      ...(path(b.speaker_path) ? { speaker_path: path(b.speaker_path) } : {}),
      ...(b.speaker_style === "circle" || b.speaker_style === "cutout" ? { speaker_style: b.speaker_style } : {}),
      ...(path(b.speaker_alt) ? { speaker_alt: path(b.speaker_alt) } : {}),
      ...(path(b.logo_path) ? { logo_path: path(b.logo_path) } : {}),
      ...(path(b.logo_alt) ? { logo_alt: path(b.logo_alt) } : {}),
      ...(path(b.flag_path) ? { flag_path: path(b.flag_path) } : {}),
      ...(path(b.skyline_path) ? { skyline_path: path(b.skyline_path) } : {}),
    },
    registration_form: v.registration_form,
    contacts: v.contacts,
    display: v.display,
    programme: v.programme,
    ...(isSafeEditionBrochurePath(brochurePath) ? { brochure_path: brochurePath } : {}),
    theme: {
      primary: color(t.primary, base.theme.primary), secondary: color(t.secondary, base.theme.secondary),
      deep: color(t.deep, base.theme.deep), surface: color(t.surface, base.theme.surface), text: color(t.text, base.theme.text),
      accent: color(t.accent, base.theme.accent), gradient_start: color(t.gradient_start, base.theme.gradient_start),
      gradient_end: color(t.gradient_end, base.theme.gradient_end),
    },
    pattern: {
      type: patternType, color: color(p.color, base.pattern.color),
      size: typeof p.size === "number" && Number.isInteger(p.size) ? Math.min(120, Math.max(8, p.size)) : base.pattern.size,
    },
  };
}

export interface ActiveEdition {
  id: string | null; code: string; status: string | null; title: string; editionLabel: string; editionNumber: number; tagline: string; speaker: string; organizer: string;
  startsAtIso: string; endsAtIso: string; registrationDeadlineIso: string | null; dateLabel: string; weekday: string; day: string; monthYear: string; venue: string; city: string; shortCity: string;
  duration: string; capacity: number; registrationOpen: boolean | null; fromDatabase: boolean;
  publicName: string; publicSlug: string; publicOrder: number; publicActive: boolean; isFeatured: boolean; siteConfig: EditionSiteConfig;
}

const nz = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Database values win field by field; anything missing falls back to the built-in constants. */
export function buildActiveEdition(row: EditionRow | null): ActiveEdition {
  const startsAtIso = nz(row?.starts_at) ?? fallback.startsAtIso;
  const city = nz(row?.venue_city) ?? fallback.city;
  return {
    id: row?.id ?? null,
    code: row?.code ?? fallback.code,
    status: row?.status ?? null,
    title: nz(row?.title) ?? fallback.title,
    editionNumber: row?.edition_number ?? fallback.number,
    editionLabel: row ? `Edition ${row.edition_number}` : fallback.editionLabel,
    tagline: nz(row?.subtitle) ?? fallback.tagline,
    speaker: fallback.speaker, organizer: fallback.organizer, duration: fallback.duration,
    startsAtIso,
    endsAtIso: nz(row?.ends_at) ?? defaultEndIso(startsAtIso),
    registrationDeadlineIso: nz(row?.registration_deadline),
    dateLabel: formatLongDate(startsAtIso), weekday: formatWeekday(startsAtIso), day: formatDay(startsAtIso), monthYear: formatMonthYearShort(startsAtIso),
    venue: nz(row?.venue_name) ?? fallback.venue,
    city, shortCity: city.split(",")[0].trim(),
    capacity: row?.capacity ?? fallback.capacity,
    registrationOpen: row ? row.registration_open : null,
    fromDatabase: row !== null,
    publicName: nz(row?.public_name) ?? nz(row?.title) ?? fallback.title,
    publicSlug: nz(row?.public_slug) ?? (row?.code ?? fallback.code).toLowerCase(),
    publicOrder: row?.public_order ?? row?.edition_number ?? fallback.number,
    publicActive: row?.public_active ?? row !== null,
    isFeatured: row?.is_featured ?? false,
    siteConfig: siteConfig(row?.site_config),
  };
}
