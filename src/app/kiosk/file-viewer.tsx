"use client";

import { useEffect, useState } from "react";
import type { EventFile } from "@/lib/event-files";
import { fileHref } from "@/lib/file-meta";

// 03d: a Maps & info file shown inside the kiosk (a PDF's pages drawn as pictures, or the image), never a new tab or the
// browser's PDF viewer, so the kiosk can't be left this way. Files load through today's /files/<id> check.

async function pdfPages(url: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ url }).promise;
  const pages: string[] = [];
  // At most 20 pages: a map or a flyer, not a handbook.
  for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 1600 / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    pages.push(canvas.toDataURL("image/png"));
  }
  return pages;
}

export function FileViewer({ file, onBack }: { file: EventFile; onBack: () => void }) {
  const pdf = file.content_type === "application/pdf";
  const [pages, setPages] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!pdf) return;
    let live = true;
    pdfPages(fileHref(file.id))
      .then((p) => live && setPages(p))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [file.id, pdf]);
  return (
    <div className="px-4 py-4">
      <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
        ‹ Back to sign-up
      </button>
      <h1 className="mt-2 text-2xl font-semibold">{file.label}</h1>
      <p className="mt-1 text-sm text-muted">
        {pdf ? (pages ? `PDF · ${pages.length} ${pages.length === 1 ? "page" : "pages"} · ` : "PDF · ") : ""}Shown here so you stay in the sign-up. Pinch to zoom.
      </p>
      <div className="mt-4 space-y-3">
        {failed ? (
          <p className="rounded-lg border border-border bg-surface p-4 text-sm">This file couldn&apos;t be shown. Ask an organizer for a copy.</p>
        ) : pdf ? (
          pages ? (
            pages.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt={`${file.label}, page ${i + 1}`} className="w-full rounded-lg border border-border bg-white" />
            ))
          ) : (
            <p className="text-sm text-muted">Loading…</p>
          )
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fileHref(file.id)} alt={file.label} onError={() => setFailed(true)} className="w-full rounded-lg border border-border bg-white" />
        )}
      </div>
    </div>
  );
}
