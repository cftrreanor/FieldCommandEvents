import { ImageResponse } from "next/og";
import { brand } from "@/lib/brand";
import { loadPreview } from "@/lib/signup-preview";

// The picture a shared event or sign-up link shows (trust signals, 2026-12-17): the group's name, the event's, and
// "Sat, Apr 24 · No account needed", large enough to read at chat size (panel finding 9). Long names wrap to 2 lines,
// then end with "…". A draft shows only the product's name.
export const alt = "The event, the group running it, and its day";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** At most `max` characters, cut at a word, with "…". */
function clamp(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await loadPreview(slug);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "64px 72px",
          background: "#0B3558",
          color: "white",
        }}
      >
        {p ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {p.organizer && <div style={{ display: "flex", fontSize: 52, fontWeight: 600, color: "#C8D4E0" }}>{clamp(p.organizer, 38)}</div>}
            <div style={{ display: "flex", marginTop: 24, fontSize: 104, fontWeight: 500, lineHeight: 1.05, letterSpacing: -3 }}>{clamp(p.title, 38)}</div>
            <div style={{ display: "flex", marginTop: 24, fontSize: 52, fontWeight: 600 }}>{p.line}</div>
          </div>
        ) : (
          <div style={{ fontSize: 72, fontWeight: 600 }}>{brand.name}</div>
        )}
      </div>
    ),
    size,
  );
}
