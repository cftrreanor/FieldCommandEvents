import "server-only";
import { cookies } from "next/headers";
import { aPrize, BOOTH_PATH, boothMoment, boothWords, clock, clockAt, drawingEvents, drawingWords, entryWords, longDay, nextDrawing, prizeWord, whenDay, type BoothPage, type PrizePage } from "@/lib/booth";
import { minutesUntil } from "@/lib/booth-floor";
import { brand } from "@/lib/brand";
import { emailLayout, pause, sendEmail } from "@/lib/email";
import { buildIcs, googleCalendarUrl } from "@/lib/ics";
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

/** On the booking page's address only: whose prize page they came from. Set by /api/booth-call. */
export const BOOTH_CALL_COOKIE = "booth_call";

/** Someone booking a call from their prize page: the name and email to fill in. Null for everyone else. */
export async function boothCaller(): Promise<{ name: string; email: string } | null> {
  const token = (await cookies()).get(BOOTH_CALL_COOKIE)?.value;
  if (!token) return null;
  const p = await loadPrizePage(token).catch((e) => {
    console.error("Filling in a booth call failed", e);
    return null;
  });
  return p && !p.call_at ? { name: p.name.slice(0, 120), email: p.email } : null;
}

/** The call they just booked counts: 2 more entries, and their Pipeline card says so. Never throws: the call is booked.
 * The cookie stays for its 2 hours, so someone who cancels and books again still gets them; asking twice is safe. */
export async function tagBoothCall(booking: string): Promise<void> {
  try {
    const token = (await cookies()).get(BOOTH_CALL_COOKIE)?.value;
    if (!token) return;
    const { error } = await createAdminClient().rpc("booth_call", { p_token: token, p_booking: booking });
    if (error) console.error("booth_call failed", error);
  } catch (e) {
    console.error("tagBoothCall failed", e);
  }
}

/** The calendar file's name, on the prize page and in the email. */
export const DRAWINGS_FILE = "event-day-kit-drawings.ics";

/** The email with their prize page's link: their prize, that they have it already (the booth laptop), or that the wheel was empty. Nothing they typed is in it. */
async function prizeEmail(page: BoothPage, p: PrizePage, url: string) {
  const now = new Date(page.now);
  const { today } = boothMoment(page.days, now);
  // One kit per person: a winner isn't in any more drawings.
  const next = page.drawing_on && p.draw?.status !== "won" ? nextDrawing(page.days, now) : null;
  const [soonest, ...later] = next ? drawingEvents(page, now) : [];
  // A spin saved on the laptop can arrive the day after, so the day alone can't say if the wheel was empty.
  const spin = p.spin && (p.email_out === undefined ? p.spin.day === today : !p.email_out) ? p.spin : null;
  const closes = page.days.find((d) => d.day === (spin?.day ?? today))?.closes;
  // Won on our booth laptop: they have the prize already.
  const inHand = Boolean(spin?.picked_up_at);
  const key = inHand ? "booth_prize_laptop" : spin ? "booth_prize" : "booth_out";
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
        paragraphs: [
          inHand
            ? `Thanks for spinning the wheel at ${vars.booth}. Your prize page has your entries and the next drawing.`
            : `Open your prize page and show the code at ${vars.booth} by ${vars.pick_up_by} to pick it up.`,
        ],
      }
    : {
        subject: `Your prize page from ${brand.name}`,
        heading: "We ran out of prizes for today",
        paragraphs: ["Sorry, it was a busy day at the booth. Your prize page says when you can spin again."],
      };
  const { html, text } = emailLayout({
    heading: custom?.heading || built.heading,
    paragraphs: [...(custom?.paragraphs ?? built.paragraphs), ...(next ? [partWords(key, saved, "drawing", vars), partWords(key, saved, later.length ? "calendar" : "calendar_last", vars)] : [])].filter(Boolean),
    button: { label: custom?.button || "Open my prize page", url },
    ...(soonest ? { link: { label: "Add the next drawing to Google Calendar", url: googleCalendarUrl(soonest) } } : {}),
    footer: partWords(key, saved, "footer", vars) || undefined,
  });
  return {
    subject: custom?.subject || built.subject,
    html,
    text,
    ...(soonest ? { attachments: [{ filename: DRAWINGS_FILE, content: buildIcs("PUBLISH", [soonest, ...later]), contentType: "text/calendar; charset=utf-8" }] } : {}),
  };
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

/**
 * Tells a timed winner they have a few minutes to reach the booth. Claimed first, so it's sent once, and tried again
 * twice if it fails: there's no point in sending it late. Never throws.
 */
export async function sendDrawEmail(draw: string, origin: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const load = await loadBoothPage(BOOTH_PATH);
    if (load.status !== "ok") return;
    for (let i = 0; i < 3; i++) {
      const { data, error } = await admin.rpc("booth_claim_draw_email", { p_draw: draw });
      if (error) return console.error("booth_claim_draw_email failed", error);
      const row = data as { email: string; token: string; until: string; day: string } | null;
      if (!row) return;
      const ok = Boolean(await sendEmail({ to: row.email, ...(await winnerEmail(load.page, row, `${origin}/${BOOTH_PATH}/prize/${row.token}`)), fromApp: true }).catch(() => null));
      const { error: doneError } = await admin.rpc("booth_draw_email_done", { p_draw: draw, p_sent: ok });
      if (doneError) console.error("booth_draw_email_done failed", doneError);
      if (ok || minutesUntil(row.until, new Date()) < 2) return;
      await pause(2000);
    }
  } catch (e) {
    console.error("sendDrawEmail failed", e);
  }
}

async function winnerEmail(page: BoothPage, row: { until: string; day: string }, url: string) {
  const key = "booth_winner";
  const vars = { booth: boothWords(page.booth), come_by: clockAt(row.until), last_day: longDay(page.days[page.days.length - 1].day) };
  const saved = await loadSystemEmail(key);
  const custom = customWords(key, saved, vars);
  const again = page.days.some((d) => d.day > row.day);
  const { html, text } = emailLayout({
    heading: custom?.heading || "Your name was drawn",
    paragraphs: [
      ...(custom?.paragraphs ?? [`We drew your name for the Event Day Kit. Come to ${vars.booth} by ${vars.come_by} to get it.`]),
      partWords(key, saved, again ? "late" : "late_last", vars),
    ].filter(Boolean),
    button: { label: custom?.button || "Open my prize page", url },
    footer: partWords(key, saved, "footer", vars) || undefined,
  });
  return { subject: custom?.subject || `Your name was drawn: come to ${vars.booth} by ${vars.come_by}`, html, text };
}
