export interface Session { time: string; title: string; description: string; speaker: string }
export const MAX_SESSIONS = 20;

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/** A session needs a title; everything else is optional. */
export function buildSession(time: unknown, title: unknown, description: unknown, speaker: unknown): Session | null {
  const t = clean(title, 120);
  if (!t) return null;
  return { time: clean(time, 40), title: t, description: clean(description, 500), speaker: clean(speaker, 80) };
}

/** Reads the stored site_settings value ({ items: Session[] }); null when nothing usable is stored. */
export function parseProgramme(value: unknown): Session[] | null {
  const items = (value as { items?: unknown } | null | undefined)?.items;
  if (!Array.isArray(items)) return null;
  const out: Session[] = [];
  for (const it of items.slice(0, MAX_SESSIONS)) {
    const r = it as Partial<Record<keyof Session, unknown>> | null;
    const s = r ? buildSession(r.time, r.title, r.description, r.speaker) : null;
    if (s) out.push(s);
  }
  return out.length ? out : null;
}
