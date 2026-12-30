import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { defaultEndIso, eventPhase, formatDay, formatLongDate, formatMonthYearShort, formatWeekday } from "@/modules/events/timing";
import { buildActiveEdition, type EditionRow } from "@/modules/events/edition-model";
import { buildContact, displayPhone, parseStoredContacts } from "@/modules/events/contacts";
import { buildSession, parseProgramme } from "@/modules/events/programme";
import { seatsInfo } from "@/modules/events/seats";
import { registrationLimitKeys } from "@/modules/registration/limits";
import { evaluateReadiness, legalReady, type ReadinessInput } from "@/modules/admin/readiness-checks";
import { canRenderName, generateCertificatesPdf, needsUnicodeFont } from "@/modules/certificates/pdf";

const START = "2026-12-19T00:00:00+05:30";

describe("event phase (countdown states)", () => {
  const at = (iso: string) => new Date(iso).getTime();
  it("default end is 23:59:59 IST on the start date", () => { expect(defaultEndIso(START)).toBe("2026-12-19T23:59:59+05:30"); });
  it("before / exactly at start / live all day / after", () => {
    expect(eventPhase(at("2026-12-18T23:59:59+05:30"), START)).toBe("before");
    expect(eventPhase(at("2026-12-19T00:00:00+05:30"), START)).toBe("live");
    expect(eventPhase(at("2026-12-19T12:00:00+05:30"), START)).toBe("live");
    expect(eventPhase(at("2026-12-19T23:59:59+05:30"), START)).toBe("live");
    expect(eventPhase(at("2026-12-20T00:00:00+05:30"), START)).toBe("after");
  });
  it("an explicit end time wins", () => {
    const end = "2026-12-19T18:00:00+05:30";
    expect(eventPhase(at("2026-12-19T17:59:59+05:30"), START, end)).toBe("live");
    expect(eventPhase(at("2026-12-19T18:00:01+05:30"), START, end)).toBe("after");
  });
  it("formats in IST regardless of server timezone", () => {
    expect(formatLongDate(START)).toBe("19 December 2026"); expect(formatWeekday(START)).toBe("Saturday");
    expect(formatDay(START)).toBe("19"); expect(formatMonthYearShort(START)).toBe("Dec 2026");
  });
});

describe("active edition: database overrides, constants are the fallback", () => {
  const row: EditionRow = { id: "edition-4", code: "INF4", edition_number: 4, title: "Qatar Edition", subtitle: "New theme", starts_at: "2027-03-06T04:30:00+00:00", ends_at: null, registration_deadline: null, venue_name: "Grand Hall", venue_city: "Kochi", capacity: 120, registration_open: true };
  it("uses DB values", () => {
    const e = buildActiveEdition(row);
    expect(e).toMatchObject({ code: "INF4", title: "Qatar Edition", editionLabel: "Edition 4", venue: "Grand Hall", city: "Kochi", shortCity: "Kochi", capacity: 120, registrationOpen: true, tagline: "New theme", fromDatabase: true });
    expect(e.dateLabel).toBe("6 March 2027"); expect(e.endsAtIso).toBe("2027-03-06T23:59:59+05:30");
  });
  it("keeps public routing and appearance settings edition-specific", () => {
    const e = buildActiveEdition({
      ...row, public_name: "Dubai Edition", public_slug: "dubai", public_order: 2, public_active: true, is_featured: false,
      site_config: { theme: { primary: "#123456" }, branding: { flag_path: "branding/dubai.png" } },
    });
    expect(e).toMatchObject({
      publicName: "Dubai Edition", publicSlug: "dubai", publicOrder: 2, publicActive: true, isFeatured: false,
      siteConfig: { theme: { primary: "#123456" }, branding: { flag_path: "branding/dubai.png" } },
    });
  });
  it("falls back field by field when the DB is empty or has nulls", () => {
    const f = buildActiveEdition(null);
    expect(f.code).toBe("INF3"); expect(f.editionNumber).toBe(4); expect(f.editionLabel).toBe("Edition 4");
    expect(f.fromDatabase).toBe(false); expect(f.registrationOpen).toBeNull();
    const partial = buildActiveEdition({ ...row, title: "  ", starts_at: null, venue_name: null, venue_city: null, subtitle: "  " });
    expect(partial.title).toBe(f.title); expect(partial.startsAtIso).toBe(f.startsAtIso); expect(partial.venue).toBe(f.venue); expect(partial.tagline).toBe(f.tagline);
  });
});

describe("contacts and programme parsing", () => {
  it("validates and normalises phones", () => {
    expect(buildContact("  Office ", "85899 90060")).toEqual({ name: "Office", phone: "+91 8589990060", wa: "918589990060" });
    expect(buildContact("X", "123")).toBeNull(); expect(buildContact("", "8589990060")).toBeNull();
    expect(displayPhone("+14155550123")).toBe("+14155550123");
  });
  it("skips disabled rows; null when nothing usable", () => {
    const v = { items: [{ name: "A", phone: "8589990060", enabled: true }, { name: "B", phone: "9544724262", enabled: false }, { name: "C", phone: "bad" }] };
    expect(parseStoredContacts(v)?.map((c) => c.name)).toEqual(["A"]);
    expect(parseStoredContacts({ items: [] })).toBeNull(); expect(parseStoredContacts(null)).toBeNull(); expect(parseStoredContacts({ items: "x" })).toBeNull();
  });
  it("programme sessions need a title; control characters are stripped", () => {
    expect(buildSession("10:00", "", "d", "s")).toBeNull();
    expect(buildSession("10:00\n", "Opening\u0000", " desc ", "")).toEqual({ time: "10:00", title: "Opening", description: "desc", speaker: "" });
    expect(parseProgramme({ items: [{ title: "A" }, { time: "x" }] })).toHaveLength(1); expect(parseProgramme({})).toBeNull();
  });
});

describe("seats and rate-limit keys", () => {
  it("urgency only under 20% left", () => {
    expect(seatsInfo(200, 100)).toEqual({ remaining: 100, soldOut: false, low: false });
    expect(seatsInfo(200, 170)).toMatchObject({ remaining: 30, low: true });
    expect(seatsInfo(200, 200)).toMatchObject({ soldOut: true, low: false });
    expect(seatsInfo(200, 999).remaining).toBe(0);
  });
  it("per-person key is stable, case-insensitive, hashed, and differs between people on one network", () => {
    const a = registrationLimitKeys("1.2.3.4", " A@x.com "), b = registrationLimitKeys("1.2.3.4", "a@x.com"), c = registrationLimitKeys("1.2.3.4", "b@x.com");
    expect(a).toEqual(b); expect(a.person).not.toBe(c.person); expect(a.network).toBe(c.network); expect(a.person).not.toContain("a@x.com");
  });
});

describe("launch readiness", () => {
  const ok: ReadinessInput = { registrationOpen: true, hasEndTime: true, feeConfigured: true, methodEnabled: true, payoutDetails: true, emailConfigured: true, whatsappGroupSet: true, privacyPublished: true, termsPublished: true, logoUploaded: true, speakerUploaded: true, mfaRequired: true, programmePublished: true };
  it("all green when everything is set; blockers flagged when not", () => {
    expect(evaluateReadiness(ok).every((c) => c.ok)).toBe(true);
    const bad = evaluateReadiness({ ...ok, feeConfigured: false, logoUploaded: false });
    expect(bad.find((c) => c.key === "fee")).toMatchObject({ ok: false, blocker: true });
    expect(bad.find((c) => c.key === "logo")).toMatchObject({ ok: false, blocker: false });
  });
  it("registration can't open without both legal pages", () => {
    expect(legalReady({ privacyPublished: true, termsPublished: true })).toBe(true);
    expect(legalReady({ privacyPublished: true, termsPublished: false })).toBe(false);
  });
});

describe("certificates in Indic scripts", () => {
  const base = { eventTitle: "Influencia", eventDate: "19 December 2026", organizer: "Influencia Team", verifyUrl: "https://example.com/v" };
  it("detects scripts that need the embedded font", () => {
    expect(needsUnicodeFont("മലയാളം")).toBe(true); expect(needsUnicodeFont("Aisha Rahman")).toBe(false);
    expect(canRenderName("மதி")).toBe(true); expect(canRenderName("محمد")).toBe(false);
  });
  it("generates a valid PDF for Latin, Malayalam, mixed and hostile names; the Malayalam one embeds a font", async () => {
    const latin = await generateCertificatesPdf([{ ...base, name: "Aisha Rahman", code: "CERT-AAAA-BBBB-CCCC-DDDD" }]);
    const mixed = await generateCertificatesPdf([{ ...base, name: "മുഹമ്മദ് Rashid", code: "CERT-AAAA-BBBB-CCCC-DDDD" }, { ...base, name: "محمد ✓ <script>", code: "CERT-EEEE-FFFF-GGGG-HHHH" }]);
    expect((await PDFDocument.load(mixed)).getPageCount()).toBe(2);
    expect(mixed.length).toBeGreaterThan(latin.length + 5000);
  });
});
