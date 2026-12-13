// How a shared file is named and opened, for pages and browser code alike (event-files.ts is server-only).

export const fileHref = (id: string) => `/files/${id}`;

/** "PDF · 2.4 MB" */
export function fileMeta(f: { content_type: string; size_bytes: number }) {
  const kind = f.content_type === "application/pdf" ? "PDF" : "Image";
  const mb = f.size_bytes / (1024 * 1024);
  return `${kind} · ${mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(f.size_bytes / 1024))} KB`}`;
}
