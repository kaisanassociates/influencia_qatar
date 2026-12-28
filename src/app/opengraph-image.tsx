import { ImageResponse } from "next/og";
import { getActiveEdition } from "@/modules/events/active-edition";

export const alt = "Influencia event";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** 1200×630 share card for WhatsApp / Facebook / LinkedIn / X. Text comes from the active edition (with built-in fallback). */
export default async function Image() {
  const e = await getActiveEdition();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, color: "white", background: "radial-gradient(ellipse at 82% 18%, #8a15383d 0%, transparent 36%), linear-gradient(132deg, #7a1737 0%, #4d1028 64%, #350b1c 100%)" }}>
        <div style={{ display: "flex", fontSize: 34, letterSpacing: 8, textTransform: "uppercase", color: "#c6a15b" }}>{e.editionLabel}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 138, fontWeight: 500, letterSpacing: -4, lineHeight: 1, fontFamily: "serif" }}>{e.title}</div>
          <div style={{ display: "flex", fontSize: 36, marginTop: 24, opacity: 0.92 }}>{e.tagline}</div>
        </div>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 600 }}>{e.dateLabel} · {e.venue}, {e.city}</div>
      </div>
    ),
    { ...size },
  );
}
