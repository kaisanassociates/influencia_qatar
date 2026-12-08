import { normalizePhone } from "@/modules/registration/schemas";

export interface Contact { name: string; phone: string; wa: string }
export const MAX_CONTACTS = 8;

/** "+918589990060" -> "+91 8589990060" (Indian numbers are grouped for readability); other countries are shown as stored. */
export function displayPhone(e164: string): string {
  return /^\+91\d{10}$/.test(e164) ? `+91 ${e164.slice(3)}` : e164;
}

/** Validates one name + phone pair. Returns null if either is unusable. */
export function buildContact(name: unknown, phone: unknown): Contact | null {
  const n = typeof name === "string" ? name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "";
  const e164 = typeof phone === "string" ? normalizePhone(phone) : null;
  if (!n || !e164) return null;
  return { name: n, phone: displayPhone(e164), wa: e164.replace(/^\+/, "") };
}

/** Reads the stored site_settings value ({ items: [{ name, phone, enabled }] }); null when nothing usable is stored. */
export function parseStoredContacts(value: unknown): Contact[] | null {
  const items = (value as { items?: unknown } | null | undefined)?.items;
  if (!Array.isArray(items)) return null;
  const out: Contact[] = [];
  for (const it of items.slice(0, MAX_CONTACTS)) {
    const r = it as { name?: unknown; phone?: unknown; enabled?: unknown } | null;
    if (!r || r.enabled === false) continue;
    const c = buildContact(r.name, r.phone); if (c) out.push(c);
  }
  return out.length ? out : null;
}
