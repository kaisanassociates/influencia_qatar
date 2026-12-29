import { edition as fallback } from "./site-content";
import { defaultEndIso, formatDay, formatLongDate, formatMonthYearShort, formatWeekday } from "./timing";

/** The columns of event_editions the public site may read (see migration 0017 for the column grant). */
export interface EditionRow {
  code: string; edition_number: number; title: string | null; subtitle: string | null;
  starts_at: string | null; ends_at: string | null; registration_deadline: string | null; venue_name: string | null; venue_city: string | null;
  capacity: number; registration_open: boolean;
}

export interface ActiveEdition {
  code: string; title: string; editionLabel: string; editionNumber: number; tagline: string; speaker: string; organizer: string;
  startsAtIso: string; endsAtIso: string; registrationDeadlineIso: string | null; dateLabel: string; weekday: string; day: string; monthYear: string; venue: string; city: string; shortCity: string;
  duration: string; capacity: number; registrationOpen: boolean | null; fromDatabase: boolean;
}

const nz = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Database values win field by field; anything missing falls back to the built-in constants. */
export function buildActiveEdition(row: EditionRow | null): ActiveEdition {
  const startsAtIso = nz(row?.starts_at) ?? fallback.startsAtIso;
  const city = nz(row?.venue_city) ?? fallback.city;
  return {
    code: row?.code ?? fallback.code,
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
  };
}
