import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";
import { pdfSafe } from "@/modules/certificates/pdf";

export interface EpassData {
  name: string;
  reference: string;
  editionTitle: string;
  startsAt: string | null;
  venueName: string | null;
  venueCity: string | null;
  checkInToken: string;
}

const CRIMSON = rgb(0.78, 0.055, 0.14);
const MAROON = rgb(0.22, 0.04, 0.08);
const GOLD = rgb(0.82, 0.68, 0.36);
const WARM = rgb(0.98, 0.96, 0.94);
const CHARCOAL = rgb(0.13, 0.1, 0.11);

function eventDate(startsAt: string | null) {
  if (!startsAt) return "Date to be announced";
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export async function generateEpassPdf(data: EpassData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`E-pass ${data.reference}`);
  pdf.setAuthor("Influencia");
  pdf.setCreator("Influencia");
  pdf.setSubject(`${data.editionTitle} admission pass`);

  const page = pdf.addPage([612, 396]);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const draw = (text: string, x: number, y: number, size: number, font: PDFFont, color = CHARCOAL, maxWidth = 340) => {
    const safe = pdfSafe(font, text).text;
    let fitted = size;
    while (fitted > 8 && font.widthOfTextAtSize(safe, fitted) > maxWidth) fitted -= 1;
    page.drawText(safe, { x, y, size: fitted, font, color });
  };

  page.drawRectangle({ x: 0, y: 0, width: 612, height: 396, color: WARM });
  page.drawRectangle({ x: 18, y: 18, width: 576, height: 360, borderColor: CRIMSON, borderWidth: 3 });
  page.drawRectangle({ x: 20, y: 326, width: 572, height: 50, color: MAROON });
  draw("INFLUENCIA", 42, 350, 20, sansBold, rgb(1, 1, 1), 330);
  draw("EVENT E-PASS", 42, 334, 9, sansBold, GOLD, 330);

  draw(data.editionTitle, 42, 291, 22, sansBold, MAROON, 350);
  draw("PARTICIPANT", 42, 264, 9, sansBold, CRIMSON, 340);
  draw(data.name, 42, 237, 23, sansBold, CHARCOAL, 350);
  draw("REGISTRATION ID", 42, 195, 9, sansBold, CRIMSON, 340);
  draw(data.reference, 42, 173, 16, sansBold, MAROON, 350);

  draw("DATE", 42, 135, 9, sansBold, CRIMSON, 150);
  draw(eventDate(data.startsAt), 42, 114, 11, sans, CHARCOAL, 180);
  draw("VENUE", 242, 135, 9, sansBold, CRIMSON, 150);
  draw([data.venueName, data.venueCity].filter(Boolean).join(", ") || "Venue to be announced", 242, 114, 11, sans, CHARCOAL, 165);

  page.drawRectangle({ x: 426, y: 74, width: 146, height: 224, color: rgb(1, 1, 1), borderColor: GOLD, borderWidth: 1.5 });
  const qrData = await QRCode.toDataURL(data.checkInToken, { margin: 1, width: 320, errorCorrectionLevel: "M" });
  const qr = await pdf.embedPng(Buffer.from(qrData.split(",")[1], "base64"));
  page.drawImage(qr, { x: 444, y: 145, width: 110, height: 110 });
  const qrLabel = "SCAN TO CHECK IN";
  draw(qrLabel, 444 + (110 - sansBold.widthOfTextAtSize(qrLabel, 8)) / 2, 127, 8, sansBold, MAROON, 110);
  draw("Present this personal pass at the event entrance.", 42, 48, 9, sans, CHARCOAL, 360);

  return pdf.save();
}
