import fs from "node:fs";
import path from "node:path";
import "regenerator-runtime/runtime";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";

export interface CertificateData {
  name: string; eventTitle: string; eventDate: string; venue?: string; organizer: string;
  signatoryName?: string; signatoryTitle?: string; signaturePng?: Uint8Array | null;
  code: string; verifyUrl: string; heading?: string; bodyText?: string;
}

const CRIMSON = rgb(0.702, 0.055, 0.098), MAROON = rgb(0.475, 0.024, 0.035), GOLD = rgb(0.839, 0.678, 0.314), CHAR = rgb(0.11, 0.09, 0.09);

/** Fonts (assets/fonts) that cover Malayalam, Devanagari and Tamil. Replace the files, or edit this table, to use other fonts. */
const FONT_FILES = { regular: "FreeSerif.ttf", bold: "FreeSerifBold.ttf" } as const;
/** Unicode blocks the embedded fonts are used for. Arabic is intentionally absent: right-to-left shaping is unverified. */
const UNICODE_RANGES: readonly [number, number][] = [[0x0900, 0x097f] /* Devanagari */, [0x0b80, 0x0bff] /* Tamil */, [0x0d00, 0x0d7f] /* Malayalam */, [0x200c, 0x200d] /* ZWNJ / ZWJ */];
const inRanges = (cp: number) => UNICODE_RANGES.some(([a, b]) => cp >= a && cp <= b);

/** True when the text contains characters that need the embedded Unicode font. */
export const needsUnicodeFont = (text: string) => [...text.normalize("NFC")].some((ch) => inRanges(ch.codePointAt(0)!));

let fontCache: { regular: Buffer; bold: Buffer } | null | undefined;
function loadUnicodeFonts() {
  if (fontCache !== undefined) return fontCache;
  try {
    const dir = path.join(process.cwd(), "assets", "fonts");
    fontCache = { regular: fs.readFileSync(path.join(dir, FONT_FILES.regular)), bold: fs.readFileSync(path.join(dir, FONT_FILES.bold)) };
  } catch { fontCache = null; } // font files missing: generation still works, the old "?" fallback applies
  return fontCache;
}

/** Characters a font cannot draw are replaced so generation never fails (the admin is warned in the UI). */
export function pdfSafe(font: PDFFont, text: string): { text: string; lossy: boolean } {
  const set = new Set(font.getCharacterSet());
  let lossy = false;
  const out = [...text.normalize("NFC")].map((ch) => {
    if (set.has(ch.codePointAt(0)!)) return ch;
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (base && [...base].every((c) => set.has(c.codePointAt(0)!))) return base;
    lossy = true; return "?";
  }).join("");
  return { text: out.replace(/[\r\n\t]+/g, " "), lossy };
}

/** Latin, combining marks, and the scripts we embed fonts for can be printed; anything else (e.g. Arabic) cannot. */
export const canRenderName = (name: string) =>
  [...name.normalize("NFC")].every((ch) => { const cp = ch.codePointAt(0)!; return cp <= 0x17f || (cp >= 0x300 && cp <= 0x36f) || inRanges(cp); });

function fit(font: PDFFont, text: string, size: number, max: number) { let s = size; while (s > 10 && font.widthOfTextAtSize(text, s) > max) s -= 1; return s; }

/** One A4-landscape page per certificate, in a single PDF. */
export async function generateCertificatesPdf(items: CertificateData[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(items.length === 1 ? `Certificate ${items[0].code}` : "Certificates"); pdf.setProducer("Influencia"); pdf.setCreator("Influencia");
  const serifB = await pdf.embedFont(StandardFonts.TimesRomanBold), serif = await pdf.embedFont(StandardFonts.TimesRoman), sans = await pdf.embedFont(StandardFonts.Helvetica), sansB = await pdf.embedFont(StandardFonts.HelveticaBold);

  // The big Unicode fonts are embedded (subsetted) only if some certificate actually needs them.
  const anyUnicode = items.some((c) => [c.name, c.eventTitle, c.eventDate, c.venue ?? "", c.organizer, c.signatoryName ?? "", c.signatoryTitle ?? "", c.heading ?? "", c.bodyText ?? ""].some(needsUnicodeFont));
  let uniR: PDFFont | null = null, uniB: PDFFont | null = null;
  if (anyUnicode) {
    const f = loadUnicodeFonts();
    if (f) {
      try { pdf.registerFontkit(fontkit); uniR = await pdf.embedFont(f.regular, { subset: true }); uniB = await pdf.embedFont(f.bold, { subset: true }); } catch { uniR = uniB = null; }
    }
  }
  const isBold = (f: PDFFont) => f === serifB || f === sansB;
  /** Picks the font for this text (Unicode font for Malayalam/Devanagari/Tamil, otherwise the built-in one) and sanitises it for that font. */
  const prep = (text: string, base: PDFFont): { t: string; f: PDFFont } => {
    const f = uniR && uniB && needsUnicodeFont(text) ? (isBold(base) ? uniB : uniR) : base;
    return { t: pdfSafe(f, text).text, f };
  };

  for (const c of items) {
    const W = 841.89, H = 595.28; const page = pdf.addPage([W, H]); const mid = W / 2;
    const center = (text: string, y: number, base: PDFFont, size: number, color = CHAR, max = W - 160) => {
      const { t, f } = prep(text, base); const s = fit(f, t, size, max); page.drawText(t, { x: mid - f.widthOfTextAtSize(t, s) / 2, y, size: s, font: f, color });
    };
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.969, 0.953, 0.941) });
    page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: CRIMSON, borderWidth: 6 });
    page.drawRectangle({ x: 34, y: 34, width: W - 68, height: H - 68, borderColor: GOLD, borderWidth: 1.2 });
    page.drawRectangle({ x: 0, y: H - 14, width: W, height: 14, color: MAROON });
    center("INFLUENCIA", H - 88, sansB, 20, CRIMSON);
    center(c.heading || "Certificate of Participation", H - 150, serifB, 40, MAROON);
    center("This is to certify that", H - 196, serif, 16);
    center(c.name, H - 250, serifB, 38, CRIMSON, W - 200);
    page.drawLine({ start: { x: mid - 200, y: H - 262 }, end: { x: mid + 200, y: H - 262 }, thickness: 1, color: GOLD });
    center(c.bodyText || "has participated in", H - 296, serif, 16);
    center(c.eventTitle, H - 334, serifB, 26, MAROON);
    center([c.eventDate, c.venue].filter(Boolean).join("  ·  "), H - 364, serif, 15);
    // signature block
    const sy = 120;
    if (c.signaturePng) { try { const img = await pdf.embedPng(c.signaturePng); const d = img.scale(Math.min(150 / img.width, 55 / img.height)); page.drawImage(img, { x: 190 - d.width / 2, y: sy + 6, width: d.width, height: d.height }); } catch { /* ignore a bad signature image */ } }
    page.drawLine({ start: { x: 90, y: sy }, end: { x: 290, y: sy }, thickness: 0.8, color: CHAR });
    const sig1 = prep(c.signatoryName || "Authorized Signatory", sansB), sig2 = prep(c.signatoryTitle || c.organizer, sans);
    page.drawText(sig1.t, { x: 190 - sig1.f.widthOfTextAtSize(sig1.t, 11) / 2, y: sy - 15, size: 11, font: sig1.f, color: CHAR });
    page.drawText(sig2.t, { x: 190 - sig2.f.widthOfTextAtSize(sig2.t, 9.5) / 2, y: sy - 28, size: 9.5, font: sig2.f, color: CHAR });
    const org = prep(`Organized by ${c.organizer}`, sans);
    page.drawText(org.t, { x: mid - org.f.widthOfTextAtSize(org.t, 10) / 2, y: 62, size: 10, font: org.f, color: CHAR });
    // verification QR + id
    const qr = await pdf.embedPng(Buffer.from((await QRCode.toDataURL(c.verifyUrl, { margin: 1, width: 240, errorCorrectionLevel: "M" })).split(",")[1], "base64"));
    page.drawImage(qr, { x: W - 190, y: 78, width: 90, height: 90 });
    page.drawText("Scan to verify", { x: W - 190 + 45 - sans.widthOfTextAtSize("Scan to verify", 8) / 2, y: 66, size: 8, font: sans, color: CHAR });
    page.drawText(c.code, { x: W - 190 + 45 - sansB.widthOfTextAtSize(c.code, 7.5) / 2, y: 54, size: 7.5, font: sansB, color: MAROON });
  }
  return pdf.save();
}
