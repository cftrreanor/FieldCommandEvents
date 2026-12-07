import { ImageResponse } from "next/og";
import { brand } from "@/lib/brand";

// The picture shown when the offer page is shared: the tagline and who it's for, with no dates, so a saved or
// forwarded share never shows an offer that has ended (Engineer 10).
export const alt = `${brand.name}: events without the clipboards, for fine arts programs and booster clubs`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(135deg, #071a31 0%, #0b3558 55%, #1f5a8c 100%)",
          color: "white",
        }}
      >
        <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", opacity: 0.85 }}>{brand.name}</div>
        <div style={{ marginTop: 28, fontSize: 76, fontWeight: 600, lineHeight: 1.05 }}>Events without the clipboards</div>
        <div style={{ marginTop: 32, fontSize: 30, opacity: 0.85 }}>For fine arts programs and booster clubs</div>
        <div style={{ marginTop: 16, fontSize: 26, opacity: 0.75 }}>{brand.tagline}</div>
      </div>
    ),
    size,
  );
}
