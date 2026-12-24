import "server-only";

import { after } from "next/server";
import { BOT_CHECK_FAILED, botCheckMissingLive, passesBotCheck } from "@/lib/bot-check";
import { BOOTH_PATH, checkBoothForm, saysStudent, type BoothForm, type SpinAnswer, type StudentAnswer } from "@/lib/booth";
import { sendBoothEmails } from "@/lib/booth-server";
import { getOrigin } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TRY_AGAIN = "We couldn't spin the wheel. Wait a moment, then try again, or ask us at the booth.";
/** What every spin sends with it: the bot traps of our other public forms. */
type Traps = { startedAt: number; touched: boolean; website: string };
const trapped = (t: Traps) => Boolean(t.website) || !t.touched || !t.startedAt || Date.now() - t.startedAt < 1500;

type SpinRow = { status: string; prize?: string; token?: string | null; code?: string; day?: string; entrant: string; resent?: boolean; own?: boolean };
const won = (r: SpinRow): SpinAnswer => ({ status: "won", prize: r.prize ?? "", token: r.token ?? null, code: r.code ?? "", day: r.day ?? "" });

/**
 * An adult's spin. Visitors aren't signed in, so it goes through booth_spin() with the server's key, which picks the
 * prize, lowers the stock, and saves the person in one step. `spin` is a random id their page made: a spin that
 * already went through gives the same prize back before the bot check, so a dropped connection never costs one.
 * The email with their link goes out after the answer.
 */
export async function spinWheel(campaign: string, spin: string, typed: BoothForm, traps: Traps, extra: { bot: string; mine: string; source: string }): Promise<SpinAnswer> {
  if (!UUID.test(spin)) return { status: "error", error: TRY_AGAIN };
  const admin = createAdminClient();
  const before = await admin.rpc("booth_spin_done", { p_campaign: campaign, p_spin: spin });
  if (before.data) return won(before.data as SpinRow);

  // On the live site without the bot check's keys it takes nothing: it emails whatever address is typed.
  if (botCheckMissingLive()) return { status: "error", error: "The wheel is paused for a moment. Ask us at the booth." };
  if (trapped(traps)) return { status: "error", error: "Wait a moment, then tap again." };
  if (typed.role === "student" || (typed.role === "other" && saysStudent(typed.other))) return { status: "student" };
  const { form, errors } = checkBoothForm(typed);
  if (Object.keys(errors).length) return { status: "error", error: "", errors };
  const bot = new FormData();
  bot.set("cf-turnstile-response", extra.bot);
  if (!(await passesBotCheck(bot))) return { status: "error", error: BOT_CHECK_FAILED };

  const { data, error } = await admin.rpc("booth_spin", {
    p_campaign: campaign,
    p_spin: spin,
    p_name: form.name,
    p_email: form.email,
    p_school: form.school,
    p_role: form.role,
    p_role_other: form.role === "other" ? form.other : null,
    p_news: form.news,
    p_poll: form.poll || null,
    p_source: extra.source.slice(0, 60) || null,
    p_token: /^[0-9a-f]{64}$/.test(extra.mine) ? extra.mine : null,
  });
  if (error) {
    if (error.code === "P0001") return { status: "error", error: `${error.message}.` };
    console.error("booth_spin failed", error);
    return { status: "error", error: TRY_AGAIN };
  }
  const r = data as SpinRow;
  if (r.status === "closed") return { status: "closed" };
  if (r.status === "busy") {
    // Sentry sends us an alert.
    console.error("The booth's spin limit for one hour was reached", { campaign });
    return { status: "error", error: "We're getting a lot of spins right now. Ask us at the booth." };
  }
  const origin = await getOrigin();
  after(() => sendBoothEmails(BOOTH_PATH, r.entrant, origin));
  if (r.status === "again") return { status: "again", resent: Boolean(r.resent), own: Boolean(r.own) };
  if (r.status === "out") return { status: "out", token: r.token ?? null };
  return won(r);
}

/**
 * A student's spin, totally anonymous: their answers are only counted, and nothing about them or their phone is read,
 * saved, or sent anywhere (so no bot check either: it would see their address).
 */
export async function spinStudentWheel(campaign: string, spin: string, answers: { level: string; part: string; poll: string }, traps: Traps): Promise<StudentAnswer> {
  if (!UUID.test(spin)) return { status: "error", error: TRY_AGAIN };
  if (trapped(traps)) return { status: "error", error: "Wait a moment, then tap again." };
  const { data, error } = await createAdminClient().rpc("booth_student_spin", {
    p_campaign: campaign,
    p_spin: spin,
    p_level: answers.level,
    p_part: answers.part,
    p_poll: answers.poll,
  });
  if (error) {
    console.error("booth_student_spin failed", error.code);
    return { status: "error", error: TRY_AGAIN };
  }
  const r = data as { status: "won" | "out" | "closed" | "busy"; prize?: string };
  if (r.status === "busy") {
    console.error("The booth's student spin limit for one day was reached", { campaign });
    return { status: "error", error: "We're getting a lot of spins right now. Ask us at the booth." };
  }
  if (r.status === "won") return { status: "won", prize: r.prize ?? "" };
  return { status: r.status };
}
