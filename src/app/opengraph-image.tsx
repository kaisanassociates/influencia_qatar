import { ImageResponse } from "next/og";
import { getActiveEdition } from "@/modules/events/active-edition";

export const alt = "Influencia — Programming 2027";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** 1200×630 share card for WhatsApp / Facebook / LinkedIn / X. Text comes from the active edition (with built-in fallback). */
export default async function Image() {
  const e = await getActiveEdition();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, color: "white", background: "linear-gradient(180deg, #b30e19 0%, #80070c 70%, #730305 100%)" }}>
        <div style={{ display: "flex", fontSize: 34, letterSpacing: 8, textTransform: "uppercase", color: "#d6ad50" }}>{e.editionLabel} · Programming 2027</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 150, fontWeight: 800, letterSpacing: 4, textTransform: "uppercase", lineHeight: 1 }}>Influencia</div>
          <div style={{ display: "flex", fontSize: 40, marginTop: 24, opacity: 0.92 }}>{e.speaker}’s {e.duration} Programming Workshop</div>
        </div>
        <div style={{ display: "flex", fontSize: 38, fontWeight: 600 }}>{e.dateLabel} · {e.venue}, {e.shortCity}</div>
      </div>
    ),
    { ...size },
  );
}
