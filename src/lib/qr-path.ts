import QRCode from "qrcode";

/** A QR code as one SVG path. Drawn on the server where it can be, so a page doesn't load the QR library. */
export function qrPath(text: string): { d: string; size: number } {
  const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  let d = "";
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return { d, size: m.size };
}
