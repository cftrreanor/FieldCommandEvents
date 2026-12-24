import "server-only";
import QRCode from "qrcode";
import { aPrize, boothMoment, boothWords, clock, drawingWords, entryWords, longDay, nextDrawing, prizeWord, whenDay, type BoothPage, type PrizePage } from "@/lib/booth";
import { brand } from "@/lib/brand";
import { emailLayout, pause, sendEmail } from "@/lib/email";
import { isSchemaError } from "@/lib/schema-check";
import { createAnonClient } from "@/lib/site-pricing";
import { createAdminClient } from "@/lib/supabase/server";
import { customWords, loadSystemEmail, partWords } from "@/lib/system-email-overrides";

// The booth's spin page on the server: what the wheel page shows, a visitor's prize page by its private link, and the
// email with that link. Brief: docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md.

export type BoothLoad = { status: "ok"; page: BoothPage } | { status: "missing" } | { status: "none" };

/** The wheel page's data, read as a visitor. "none": no such offer, or no days set. "missing": the update isn't run. */
export async function loadBoothPage(path: string): Promise<BoothLoad> {
  const { data, error } = await createAnonClient().rpc("booth_page", { p_path: path });
  if (error) {
    if (isSchemaError(error)) return { status: "missing" };
    throw new Error(`booth_page failed: ${error.message}`);
  }
  const page = data as BoothPage | null;
  return page && page.days.length ? { status: "ok", page } : { status: "none" };
}

/** A visitor's prize page, or null when no page has that link. */
export async function loadPrizePage(token: string): Promise<PrizePage | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const { data, error } = await createAdminClient().rpc("booth_prize_page", { p_token: token });
  if (error) throw new Error(`booth_prize_page failed: ${error.message}`);
  return data as PrizePage | null;
}

/** A QR code as one SVG path, so the page doesn't load the QR library. */
export function qrPath(text: string): { d: string; size: number } {
  const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  let d = "";
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return { d, size: m.size };
}

/** The email with their prize page's link: their prize, or that the wheel was empty. Nothing they typed is in it. */
async function prizeEmail(page: BoothPage, p: PrizePage, url: string) {
  const now = new Date(page.now);
  const { today } = boothMoment(page.days, now);
  const next = page.drawing_on ? nextDrawing(page.days, now) : null;
  const spin = p.spin && p.spin.day === today ? p.spin : null;
  const closes = page.days.find((d) => d.day === (spin?.day ?? today))?.closes;
  const key = spin ? "booth_prize" : "booth_out";
  const vars = {
    a_prize: spin ? aPrize(spin.prize) : "",
    prize: spin ? prizeWord(spin.prize) : "",
    booth: boothWords(page.booth),
    pick_up_by: closes ? `${clock(closes)} ${whenDay(today, spin?.day ?? today)}` : "closing",
    drawing: next ? drawingWords(next, today) : "",
    entries: entryWords(p.entries),
    last_day: longDay(page.days[page.days.length - 1].day),
  };
  const saved = await loadSystemEmail(key);
  const custom = customWords(key, saved, vars);
  const built = spin
    ? {
        subject: `Your prize from ${brand.name}: ${vars.prize}`,
        heading: `You won ${vars.a_prize}`,
        paragraphs: [`Open your prize page and show the code at ${vars.booth} by ${vars.pick_up_by} to pick it up.`],
      }
    : {
        subject: `Your prize page from ${brand.name}`,
        heading: "We ran out of prizes for today",
        paragraphs: ["Sorry, it was a busy day at the booth. Your prize page says when you can spin again."],
      };
  const { html, text } = emailLayout({
    heading: custom?.heading || built.heading,
    paragraphs: [...(custom?.paragraphs ?? built.paragraphs), ...(next ? [partWords(key, saved, "drawing", vars)] : [])].filter(Boolean),
    button: { label: custom?.button || "Open my prize page", url },
    footer: partWords(key, saved, "footer", vars) || undefined,
  });
  return { subject: custom?.subject || built.subject, html, text };
}

/**
 * Sends this person's prize page email, then any others still waiting today (a send that failed): every spin picks up
 * what an earlier one couldn't send. Each is claimed first, so it's sent once. Never throws.
 */
export async function sendBoothEmails(path: string, entrant: string, origin: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const load = await loadBoothPage(path);
    if (load.status !== "ok") return;
    for (const args of [{ p_entrant: entrant }, { p_entrant: null, p_limit: 5 }]) {
      const { data, error } = await admin.rpc("booth_claim_emails", args);
      if (error) {
        console.error("booth_claim_emails failed", error);
        return;
      }
      for (const row of (data ?? []) as { entrant: string; email: string; token: string }[]) {
        let ok = false;
        try {
          const p = await loadPrizePage(row.token);
          if (p) ok = Boolean(await sendEmail({ to: row.email, ...(await prizeEmail(load.page, p, `${origin}/${path}/prize/${row.token}`)), fromApp: true }));
        } catch (e) {
          console.error("Sending a prize page email failed", e);
        }
        const { error: doneError } = await admin.rpc("booth_email_done", { p_entrant: row.entrant, p_sent: ok });
        if (doneError) console.error("booth_email_done failed", doneError);
        if (!args.p_entrant) await pause();
      }
    }
  } catch (e) {
    console.error("sendBoothEmails failed", e);
  }
}
