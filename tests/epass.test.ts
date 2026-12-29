import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { generateEpassPdf } from "@/modules/attendance/epass-pdf";
import { streamEpassZip } from "@/modules/attendance/epass-zip";

async function readStream(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

describe("e-pass PDF", () => {
  it("renders a one-page pass with a signed check-in QR", async () => {
    const bytes = await generateEpassPdf({
      name: "Amina Ali", reference: "IRGQA27001", editionTitle: "Influencia Edition 4",
      startsAt: "2027-01-12T09:00:00+05:30", venueName: "Dubai Hall", venueCity: "Dubai",
      checkInToken: "v1.c2lnbmVkLXRlc3Q.signature",
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toBe("E-pass IRGQA27001");
  });
});

describe("e-pass ZIP stream", () => {
  it("keeps each pass in a separate PDF entry", async () => {
    const entries = (async function* () {
      yield { filename: "epass-IRGQA27001.pdf", data: new Uint8Array([1, 2, 3]) };
      yield { filename: "epass-IRGQA27002.pdf", data: new Uint8Array([4, 5, 6]) };
    })();
    const files = unzipSync(await readStream(streamEpassZip(entries)));
    expect(Object.keys(files).sort()).toEqual(["epass-IRGQA27001.pdf", "epass-IRGQA27002.pdf"]);
    expect([...files["epass-IRGQA27001.pdf"]]).toEqual([1, 2, 3]);
    expect([...files["epass-IRGQA27002.pdf"]]).toEqual([4, 5, 6]);
  });
});
