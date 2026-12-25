import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { BOOTH_PATH, boothTitle, boothWords, drawingTimes, longDay, MOST_ENTRIES, weekday } from "@/lib/booth";
import { loadBoothPage } from "@/lib/booth-server";
import { missing } from "@/lib/schema-check";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { InfoNote } from "../parts";
import { BoothShell, h2, SPIN } from "../spin/parts";

export const metadata: Metadata = { title: "Event Day Kit drawing: official rules", robots: { index: false, follow: false } };

/** False once the owner's attorney has reviewed the rules: takes the draft note off. */
const DRAFT = true;

/** The drawing's official rules, with the hours and booth from admin, so they never say a different time. */
export default async function RulesPage() {
  await connection();
  if (!isSupabaseConfigured) notFound();
  const res = await loadBoothPage(BOOTH_PATH);
  if (res.status === "missing") missing();
  if (res.status !== "ok") notFound();
  const { page } = res;
  const first = page.days[0].day;
  const last = page.days[page.days.length - 1].day;
  const year = last.slice(0, 4);
  const name = page.short_name.replace(/ \d{4}$/, "");
  const wheel: [string, string[]] = [
    "The prize wheel",
    [
      `Every spin wins a prize. Your chance of each prize depends on how many are left. If we run out for the day, you can spin again the next day${page.drawing_on ? ", and you're still in the drawing" : ""}.`,
      "Students have their own wheel. They don't give us a name, an email, or a school.",
      "Pick up your prize by the time the booth closes that day. Prizes left at closing go back on the wheel.",
    ],
  ];
  const sections: [string, string[]][] = page.drawing_on
    ? [
        ["No purchase necessary", ["The drawing is free to enter. Buying something, booking a call, or opening an account is never required."]],
        ["Who can enter", ["Adults who work with or support a school music program, such as directors, administrators, private teachers, and booster volunteers. Students can't enter the drawing."]],
        ["The prize", [`At least one Event Day Kit is drawn each day, ${longDay(first).split(", ")[1]} to ${longDay(last).split(", ")[1]}, ${year}. We may draw more at the same drawing while kits last.`]],
        [
          "When and where",
          [
            `${drawingTimes(page.days)}, Central Time, at ${boothWords(page.booth)} in the ${name} exhibit hall in ${page.city}.`,
            "Winners must come to the booth in person. Before each drawing, we announce whether the person drawn must be at the booth right then or has 10 minutes to get there. If they don't come in time, we draw again, and their entries count again the next day.",
            "Our booth screen shows first names and last initials.",
          ],
        ],
        [
          "Ways to earn entries",
          ["Fill in the spin to win form: 1 entry. The quick poll is optional and adds none.", "Ask for news and tips: 1 entry", `The most anyone can have is ${MOST_ENTRIES}.`],
        ],
        ["How it works", [`Entries carry over to each remaining drawing until you win. Each entry has the same chance. Each person can win once. ${weekday(last)} is the last drawing.`]],
        wheel,
        ["Sponsor", [brand.legalName]],
      ]
    : [["No purchase necessary", ["Spinning the wheel is free."]], ["Where", [`${boothTitle(page.booth)} in the ${name} exhibit hall in ${page.city}`]], wheel, ["Sponsor", [brand.legalName]]];
  return (
    <BoothShell title={page.drawing_on ? "Event Day Kit drawing: official rules" : "Prize wheel: official rules"} back={{ href: SPIN, label: "Back to spin to win" }}>
      <div className="mt-3 space-y-4">
        {DRAFT && <InfoNote className="text-sm font-semibold">Draft, pending attorney review</InfoNote>}
        {sections.map(([title, lines]) => (
          <section key={title}>
            <h2 className={h2}>{title}</h2>
            {lines.map((l) => (
              <p key={l} className="mt-1">
                {l}
              </p>
            ))}
          </section>
        ))}
      </div>
    </BoothShell>
  );
}
