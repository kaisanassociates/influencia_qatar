/** Pure date helpers for the event countdown and edition labels. No framework imports, so they are unit-testable. */

export type EventPhase = "before" | "live" | "after";

const IST = "Asia/Kolkata";

/** YYYY-MM-DD of an instant as seen in India. */
export function istDateKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** If no end time is stored, the event is treated as ending at 23:59:59 IST on its start date. */
export function defaultEndIso(startIso: string): string {
  return `${istDateKey(startIso)}T23:59:59+05:30`;
}

/** before: countdown; live: from start until end (inclusive of the end second); after: concluded. */
export function eventPhase(nowMs: number, startIso: string, endIso?: string | null): EventPhase {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso || defaultEndIso(startIso)).getTime();
  if (nowMs < start) return "before";
  if (nowMs <= end) return "live";
  return "after";
}

export const formatLongDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

export const formatWeekday = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: IST, weekday: "long" }).format(new Date(iso));

export const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric" }).format(new Date(iso));

export const formatMonthYearShort = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: IST, month: "short", year: "numeric" }).format(new Date(iso));
