import "server-only";

// The owner's email about 30 minutes after our booth closes each convention day (approved mock-up "Your email", 2026-12-26).
// The every-few-minutes job (/api/cron/video) sends it, and the daily job the next morning if that one didn't.
import { notifyAdmins } from "@/lib/admin-alerts";
import { BOOTH_POLL, clock, weekday } from "@/lib/booth";
import { emailLayout, type EmailRow } from "@/lib/email";
import { isSchemaError } from "@/lib/schema-check";
import { createAdminClient } from "@/lib/supabase/server";
import { customWords, loadSystemEmail } from "@/lib/system-email-overrides";

type Person = { name: string; school: string };
export type BoothDayResults = {
  campaign: string;
  short_name: string;
  drawing_on: boolean;
  day: string;
  next: { day: string; drawing: string } | null;
  leads: number;
  new: number;
  news: number;
  calls: number;
  students: number;
  in_next: number;
  handed_out: number;
  returned: number;
  winners: Person[];
  poll: Partial<Record<string, number>>;
  no_email: Person[];
  missed: (Person & { undecided: boolean })[];
  laptop_waiting: number;
  total: { leads: number; students: number; winners: number };
};

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const who = (p: Person) => `${p.name} · ${p.school}`;

async function dayEmail(r: BoothDayResults, origin: string) {
  const key = "booth_day";
  const day = weekday(r.day);
  const vars = { offer: r.short_name, day, people: count(r.leads + r.students, "person", "people"), leads: count(r.leads, "lead"), students: count(r.students, "student") };
  const custom = customWords(key, await loadSystemEmail(key), vars);
  const next = r.next && r.drawing_on ? r.next : null;
  const still = next ? `Still in ${weekday(next.day)}'s drawing` : "";
  const poll = BOOTH_POLL.map((x) => ({ label: x.label, n: r.poll[x.value] ?? 0 })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const look = [
    ...r.no_email.map((p) => `${who(p)}: we couldn't email their prize page`),
    ...r.missed.map((p) => (p.undecided ? `${who(p)}: drawn, but not marked as won or not here` : `${who(p)}: drawn, but didn't come${still && `. ${still}`}`)),
    ...(r.laptop_waiting ? [`Booth laptop: ${count(r.laptop_waiting, "person", "people")} not sent yet, so they aren't counted here. Get it back online`] : []),
  ];
  const rows: EmailRow[] = [
    { title: `Leads: ${r.leads}`, detail: `${r.new} new · ${r.news} asked for news and tips · ${r.calls} booked a call` },
    { title: `Students: ${r.students}`, detail: "Counted, with no names" },
    { title: `Prizes handed out: ${r.handed_out}`, detail: r.returned ? `${r.returned} went back on the wheel at closing` : "" },
    ...(r.drawing_on ? [{ title: "Event Day Kit winners", detail: r.winners.map(who).join("\n") || "Nobody won one today", plain: true }] : []),
    ...(poll.length ? [{ title: "What would make contest day better?", detail: poll.map((x) => `${x.label}: ${x.n}`).join("\n"), plain: true }] : []),
    ...(look.length ? [{ title: "Need a look", detail: look.join("\n"), plain: true }] : []),
  ];
  const { html, text } = emailLayout({
    heading: custom?.heading || `${day} at the booth`,
    paragraphs: [
      ...(custom?.paragraphs ?? [`${vars.people} spun the wheel today.`]),
      ...(next ? [`${r.in_next} of them ${r.in_next === 1 ? "is" : "are"} in ${weekday(next.day)}'s drawing at ${clock(next.drawing)}.`] : []),
      ...(r.next
        ? []
        : [
            `That was the last day${r.drawing_on ? ", and the drawings are done" : ""}. Over the whole convention: ${count(r.total.leads, "lead")}, ${count(r.total.students, "student spin")}${r.drawing_on ? `, and ${count(r.total.winners, "Event Day Kit winner")}` : ""}.`,
          ]),
    ],
    rows,
    button: { label: custom?.button || "See today's leads", url: `${origin}/admin/pipeline?booth=${encodeURIComponent(r.campaign)}&day=${r.day}` },
    link: { label: "Download the poll answers", url: `${origin}/admin/booth/poll` },
  });
  return { subject: custom?.subject || `${vars.offer}, ${day}: ${vars.leads} and ${vars.students}`, html, text };
}

/** Sends the email for a day that closed at least 30 minutes ago, once. Never throws. True when one went out. */
export async function sendBoothDayEmail(origin: string): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("booth_claim_day_email");
    if (error) {
      if (!isSchemaError(error)) console.error("booth_claim_day_email failed", error);
      return false;
    }
    if (!data) return false;
    const r = data as BoothDayResults;
    if (!(await notifyAdmins(await dayEmail(r, origin)))) return false;
    const { error: doneError } = await admin.rpc("booth_day_email_done", { p_campaign: r.campaign, p_day: r.day });
    if (doneError) console.error("booth_day_email_done failed", doneError);
    return true;
  } catch (e) {
    console.error("sendBoothDayEmail failed", e);
    return false;
  }
}
